import { execFile } from "node:child_process";
import { copyFile, lstat, mkdir, mkdtemp, realpath, rm, symlink, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { changedFiles } from "./store.ts";
import { type ShipResult, type ShipStep, type StudioContext, StudioError } from "./types.ts";

/** A failed ship (F12.3): the answer is 500 `{ error: { code: "ship_failed", step, output } }`. */
export class ShipError extends StudioError {
  readonly step: ShipStep;

  constructor(step: ShipStep, output: string, branch?: string) {
    super(500, "ship_failed", `Ship failed at the step "${step}".`, {
      details: { step, output, ...(branch === undefined ? {} : { branch }) },
    });
    this.step = step;
  }
}

/** The release text of F12.4. */
export const RELEASE_NOTICE =
  "Consumers get this change with the next mail-kit tag; each consumer bumps its mail-kit tag in its own session.";

/** Section 4.5's pattern for a project and a template id. */
const NAME = "[a-z][a-z0-9]*(?:-[a-z0-9]+)*";
const TEMPLATE_FILE = new RegExp(`^templates/(${NAME})/(${NAME})\\.json$`);
const MODULE_FILE = new RegExp(`^src/templates/(${NAME})\\.ts$`);

/** The end of a long log is where the failure is. */
const MAX_OUTPUT = 20_000;
const GIT_TIMEOUT = 120_000;
const CHECK_TIMEOUT = 300_000;
const MAX_TITLE = 100;

/** Variables that would point git at another repository than the one in `cwd`. */
const REPOSITORY_VARIABLES = new Set([
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_COMMON_DIR",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_NAMESPACE",
  "GIT_PREFIX",
]);

type ShipFile =
  | {
      readonly kind: "template";
      readonly path: string;
      readonly project: string;
      readonly id: string;
    }
  | { readonly kind: "module"; readonly path: string; readonly project: string };

/** Roots with a ship in progress: two ships of one checkout would race on one branch name. */
const running = new Set<string>();

function parseFile(path: string): ShipFile | null {
  const template = TEMPLATE_FILE.exec(path);
  if (template) {
    const [, project = "", id = ""] = template;
    if (project.length < 2 || project.length > 40 || id.length < 2 || id.length > 60) return null;
    return { kind: "template", path, project, id };
  }
  const module = MODULE_FILE.exec(path);
  if (module) {
    const [, project = ""] = module;
    if (project.length < 2 || project.length > 40) return null;
    return { kind: "module", path, project };
  }
  return null;
}

/** `studio/<yyyymmdd-hhmmss>` in UTC, so the name does not depend on the Mac's time zone. */
export function branchName(now: Date): string {
  const two = (value: number): string => String(value).padStart(2, "0");
  const date = `${now.getUTCFullYear()}${two(now.getUTCMonth() + 1)}${two(now.getUTCDate())}`;
  const time = `${two(now.getUTCHours())}${two(now.getUTCMinutes())}${two(now.getUTCSeconds())}`;
  return `studio/${date}-${time}`;
}

/** `feat(templates): <names>`, cut with "and N more" past `MAX_TITLE` characters. */
export function commitTitle(names: readonly string[]): string {
  const prefix = "feat(templates): ";
  let title = prefix + names.join(", ");
  for (let kept = names.length - 1; title.length > MAX_TITLE && kept > 0; kept--) {
    title = `${prefix}${names.slice(0, kept).join(", ")} and ${names.length - kept} more`;
  }
  return title;
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  const left = [...a].sort();
  const right = [...b].sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function lastOutput(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > MAX_OUTPUT ? `…${trimmed.slice(-MAX_OUTPUT)}` : trimmed;
}

interface Command {
  readonly file: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly timeout?: number;
}

interface CommandResult {
  readonly ok: boolean;
  /** stdout then stderr, or the spawn error when both are empty. */
  readonly output: string;
  readonly stdout: string;
}

/** Runs one executable with an argument array, never through a shell; never rejects. */
function runCommand(command: Command, env: NodeJS.ProcessEnv): Promise<CommandResult> {
  const timeout = command.timeout ?? GIT_TIMEOUT;
  return new Promise((resolveRun) => {
    execFile(
      command.file,
      [...command.args],
      { cwd: command.cwd, env, timeout, maxBuffer: 16 * 1024 * 1024, encoding: "utf8" },
      (error, stdout, stderr) => {
        const output = `${stdout}${stderr}`;
        if (!error) {
          resolveRun({ ok: true, output, stdout });
          return;
        }
        const reason = error.killed ? `Stopped after ${timeout} ms.` : error.message;
        resolveRun({ ok: false, output: output.trim() === "" ? reason : output, stdout });
      },
    );
  });
}

function childEnv(ctx: StudioContext): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(ctx.env)) {
    if (value !== undefined && !REPOSITORY_VARIABLES.has(name)) env[name] = value;
  }
  // The studio has no terminal: a credential prompt fails instead of hanging the request.
  env.GIT_TERMINAL_PROMPT = "0";
  env.GH_PROMPT_DISABLED = "1";
  return env;
}

/**
 * The file to copy, or null when it was deleted. Only a regular file whose real folder is
 * `templates/<project>/` is copied: a symbolic link could push any file of the Mac.
 */
async function sourceFile(root: string, file: ShipFile): Promise<string | null> {
  const source = join(root, file.path);
  let regular: boolean;
  try {
    regular = (await lstat(source)).isFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new ShipError("copy", `${file.path}: ${(error as Error).message}`);
  }
  if (!regular) throw new ShipError("copy", `${file.path} is not a regular file.`);
  const folder = await realpath(dirname(source));
  const expected = join(await realpath(root), "templates", file.project);
  if (folder !== expected) throw new ShipError("copy", `${file.path} lies outside templates/.`);
  return source;
}

/**
 * Ships `files` (equal to `changedFiles(ctx)`, else a 409) as a draft pull request (F12):
 * a temporary worktree from `origin/main` on `studio/<yyyymmdd-hhmmss>` from `ctx.now()`,
 * the files copied or removed, `src/templates/` rebuilt, `--verify` and the template tests,
 * commit, push, `gh pr create --draft`; the worktree removed in `finally`. Throws
 * `ShipError` with the failing step; `branch` is set when a commit was kept.
 */
export async function ship(files: readonly string[], ctx: StudioContext): Promise<ShipResult> {
  if (running.has(ctx.root)) {
    throw new StudioError(409, "ship_running", "A ship is already running; wait for its answer.");
  }
  running.add(ctx.root);
  try {
    return await shipOnce(files, ctx);
  } finally {
    running.delete(ctx.root);
  }
}

async function shipOnce(files: readonly string[], ctx: StudioContext): Promise<ShipResult> {
  const current = await changedFiles(ctx);
  if (!sameList(files, current)) {
    throw new StudioError(
      409,
      "conflict",
      "The changed files differ from the list you confirmed; reload the list.",
    );
  }
  if (current.length === 0) {
    throw new StudioError(409, "nothing_to_ship", "No template file has changed.");
  }
  const parsed: ShipFile[] = [];
  for (const path of [...current].sort()) {
    const file = parseFile(path);
    if (!file) throw new ShipError("files", `Not a template file or module: ${path}`);
    parsed.push(file);
  }

  const env = childEnv(ctx);
  const step = async (
    name: ShipStep,
    command: Command,
    branch?: string,
  ): Promise<CommandResult> => {
    const result = await runCommand(command, env);
    if (!result.ok) throw new ShipError(name, lastOutput(result.output), branch);
    return result;
  };
  const git = (cwd: string, args: readonly string[]): Promise<CommandResult> =>
    runCommand({ file: ctx.git, args, cwd }, env);

  // Before anything is fetched or pushed, so a missing sign-in pushes nothing (F12.3).
  await step("pull-request", { file: ctx.gh, args: ["auth", "status"], cwd: ctx.root });
  await step("fetch", {
    file: ctx.git,
    args: ["fetch", "--quiet", "origin", "main"],
    cwd: ctx.root,
  });

  const branch = branchName(ctx.now());
  const temporary = await mkdtemp(join(tmpdir(), "mail-kit-ship-"));
  const worktree = join(temporary, "worktree");
  let created = false;
  let keepBranch = false;
  try {
    await step("worktree", {
      file: ctx.git,
      args: ["worktree", "add", "--quiet", "--no-track", "-b", branch, worktree, "origin/main"],
      cwd: ctx.root,
    });
    created = true;
    try {
      await symlink(join(ctx.root, "node_modules"), join(worktree, "node_modules"), "dir");
    } catch (error) {
      throw new ShipError("worktree", `node_modules: ${(error as Error).message}`);
    }

    const templates = parsed.filter((file) => file.kind === "template");
    const added: string[] = [];
    for (const file of templates) {
      const source = await sourceFile(ctx.root, file);
      if (source === null) {
        await step("copy", {
          file: ctx.git,
          args: ["rm", "--quiet", "--ignore-unmatch", "--", file.path],
          cwd: worktree,
        });
        continue;
      }
      try {
        await mkdir(join(worktree, "templates", file.project), { recursive: true });
        await copyFile(source, join(worktree, file.path));
      } catch (error) {
        throw new ShipError("copy", `${file.path}: ${(error as Error).message}`);
      }
      added.push(file.path);
    }

    const build = "scripts/build-templates.ts";
    await step("build", { file: ctx.node, args: [build], cwd: worktree, timeout: CHECK_TIMEOUT });
    await step("verify", {
      file: ctx.node,
      args: [build, "--verify"],
      cwd: worktree,
      timeout: CHECK_TIMEOUT,
    });
    await step("test", {
      file: ctx.node,
      args: ["node_modules/vitest/vitest.mjs", "run", "test/templates.test.ts"],
      cwd: worktree,
      timeout: CHECK_TIMEOUT,
    });

    const modules = await step("commit", {
      file: ctx.git,
      args: ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", "src/templates"],
      cwd: worktree,
    });
    for (const entry of modules.stdout.split("\0")) {
      if (entry === "") continue;
      const path = entry.slice(3);
      if (parseFile(path)?.kind !== "module") {
        throw new ShipError("build", `The build wrote an unexpected file: ${path}`);
      }
      added.push(path);
    }
    if (added.length > 0) {
      await step("commit", { file: ctx.git, args: ["add", "--", ...added], cwd: worktree });
    }
    if ((await git(worktree, ["diff", "--cached", "--quiet"])).ok) {
      throw new ShipError("commit", "Nothing differs from origin/main after the rebuild.");
    }

    const ids = [...new Set(templates.map((file) => file.id))].sort();
    const names = ids.length > 0 ? ids : [...new Set(parsed.map((file) => file.project))].sort();
    const title = commitTitle(names);
    await step("commit", {
      file: ctx.git,
      args: ["commit", "--quiet", "--message", title],
      cwd: worktree,
    });

    // From here the commit exists: a failure keeps the local branch for a retry.
    keepBranch = true;
    await step(
      "push",
      {
        file: ctx.git,
        args: ["push", "--quiet", "origin", `refs/heads/${branch}:refs/heads/${branch}`],
        cwd: worktree,
      },
      branch,
    );
    const body = [
      "Shipped from the mail-kit studio.",
      "",
      "Files:",
      "",
      ...parsed.map((file) => `- \`${file.path}\``),
      "",
      RELEASE_NOTICE,
      "",
    ].join("\n");
    const opened = await step(
      "pull-request",
      {
        file: ctx.gh,
        args: [
          "pr",
          "create",
          "--draft",
          "--base",
          "main",
          "--head",
          branch,
          "--title",
          title,
          "--body",
          body,
        ],
        cwd: worktree,
      },
      branch,
    );
    const url = opened.stdout
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "")
      .at(-1);
    if (url === undefined || !/^https:\/\/\S+$/.test(url)) {
      throw new ShipError(
        "pull-request",
        lastOutput(opened.output) || "gh printed no URL.",
        branch,
      );
    }
    keepBranch = false;
    return { branch, url, notice: RELEASE_NOTICE };
  } finally {
    if (created) {
      await unlink(join(worktree, "node_modules")).catch(() => undefined);
      await git(ctx.root, ["worktree", "remove", "--force", worktree]);
    }
    await rm(temporary, { recursive: true, force: true });
    if (created && !keepBranch) await git(ctx.root, ["branch", "--quiet", "-D", branch]);
  }
}
