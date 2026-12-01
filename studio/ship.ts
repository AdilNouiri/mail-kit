import { execFile } from "node:child_process";
import { constants } from "node:fs";
import {
  type FileHandle,
  lstat,
  mkdir,
  mkdtemp,
  open,
  realpath,
  rm,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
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

/** No final link is followed; a FIFO opens at once instead of blocking, then fails `isFile`. */
const SOURCE_FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

/**
 * The template's bytes, or null when it was deleted. Everything is checked on, and read
 * from, one open handle, so a symbolic link swapped in after a check is never read: only a
 * regular file whose real folder is `templates/<project>/` is copied, since a link could
 * push any file of the Mac.
 */
async function readSource(root: string, file: ShipFile): Promise<Buffer | null> {
  const source = join(root, file.path);
  let handle: FileHandle;
  try {
    handle = await open(source, SOURCE_FLAGS);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return null;
    if (code === "ELOOP" || code === "EMLINK") {
      throw new ShipError("copy", `${file.path} is not a regular file.`);
    }
    throw new ShipError("copy", `${file.path}: ${(error as Error).message}`);
  }
  try {
    const opened = await handle.stat();
    if (!opened.isFile()) throw new ShipError("copy", `${file.path} is not a regular file.`);
    const folder = join(await realpath(root), "templates", file.project);
    const listed = await lstat(join(folder, basename(file.path)));
    if (
      (await realpath(dirname(source))) !== folder ||
      listed.dev !== opened.dev ||
      listed.ino !== opened.ino
    ) {
      throw new ShipError("copy", `${file.path} lies outside templates/.`);
    }
    return await handle.readFile();
  } catch (error) {
    if (error instanceof ShipError) throw error;
    throw new ShipError("copy", `${file.path}: ${(error as Error).message}`);
  } finally {
    await handle.close();
  }
}

interface Workspace {
  readonly temporary: string;
  readonly worktree: string;
  readonly branch: string;
  /** The worktree and its branch exist, so cleaning up removes them. */
  created: boolean;
  /** A commit exists that was not pushed or has no pull request: the branch stays. */
  keepBranch: boolean;
}

interface Cleanup {
  /** One line per worktree, folder or branch that could not be removed. */
  readonly problems: readonly string[];
  readonly branchLeft: boolean;
}

type Git = (cwd: string, args: readonly string[]) => Promise<CommandResult>;

/** Removes the worktree, its folder and, unless kept, its branch; never throws. */
async function cleanUp(space: Workspace, git: Git, root: string): Promise<Cleanup> {
  const problems: string[] = [];
  let removed = true;
  if (space.created) {
    // Unlinked first so neither git nor `rm` walks into the owner's `node_modules`.
    await unlink(join(space.worktree, "node_modules")).catch(() => undefined);
    const result = await git(root, ["worktree", "remove", "--force", space.worktree]);
    if (!result.ok) {
      removed = false;
      problems.push(`The worktree ${space.worktree} was not removed: ${lastOutput(result.output)}`);
    }
  }
  try {
    await rm(space.temporary, { recursive: true, force: true });
  } catch (error) {
    problems.push(`The folder ${space.temporary} was not removed: ${(error as Error).message}`);
  }
  // git still lists a worktree whose remove failed, and refuses to delete its branch.
  if (!removed) await git(root, ["worktree", "prune"]);
  let branchLeft = space.created && space.keepBranch;
  if (space.created && !space.keepBranch) {
    const deleted = await git(root, ["branch", "--quiet", "-D", space.branch]);
    if (!deleted.ok) {
      branchLeft = true;
      problems.push(
        `The local branch ${space.branch} was kept; delete it with git branch -D ${space.branch}: ${lastOutput(deleted.output)}`,
      );
    }
  }
  return { problems, branchLeft };
}

/** The failure, with what cleaning up left behind added to its output and branch. */
function withCleanup(error: unknown, cleanup: Cleanup, branch: string): unknown {
  if (!(error instanceof ShipError)) return error;
  if (cleanup.problems.length === 0 && !cleanup.branchLeft) return error;
  const output = error.details?.output;
  const lines = [typeof output === "string" ? output : "", ...cleanup.problems];
  return new ShipError(
    error.step,
    lastOutput(lines.filter((line) => line !== "").join("\n")),
    cleanup.branchLeft ? branch : undefined,
  );
}

/**
 * Ships `files` (equal to `changedFiles(ctx)`, else a 409) as a draft pull request (F12):
 * a temporary worktree from `origin/main` on `studio/<yyyymmdd-hhmmss>` from `ctx.now()`,
 * the files copied or removed, `src/templates/` rebuilt, `--verify` and the template tests,
 * commit, push, `gh pr create --draft`; the worktree removed after any outcome. Throws
 * `ShipError` with the failing step; `branch` is set when the local branch was kept. What
 * cleaning up could not remove is added to the error's output, or to `notice` on success.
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
  const git: Git = (cwd, args) => runCommand({ file: ctx.git, args, cwd }, env);

  // Before anything is fetched or pushed, so a missing sign-in pushes nothing (F12.3).
  // `--hostname`: a bad token for another configured host must not refuse a GitHub ship.
  await step("pull-request", {
    file: ctx.gh,
    args: ["auth", "status", "--hostname", "github.com"],
    cwd: ctx.root,
  });
  await step("fetch", {
    file: ctx.git,
    args: ["fetch", "--quiet", "origin", "main"],
    cwd: ctx.root,
  });

  const branch = branchName(ctx.now());
  const temporary = await mkdtemp(join(tmpdir(), "mail-kit-ship-"));
  const space: Workspace = {
    temporary,
    worktree: join(temporary, "worktree"),
    branch,
    created: false,
    keepBranch: false,
  };
  let outcome: { readonly result: ShipResult } | { readonly error: unknown };
  try {
    outcome = { result: await shipFrom(space, parsed, ctx, step, git) };
  } catch (error) {
    outcome = { error };
  }
  const cleanup = await cleanUp(space, git, ctx.root);
  if ("error" in outcome) throw withCleanup(outcome.error, cleanup, branch);
  if (cleanup.problems.length === 0) return outcome.result;
  return { ...outcome.result, notice: [RELEASE_NOTICE, ...cleanup.problems].join("\n") };
}

type Step = (name: ShipStep, command: Command, branch?: string) => Promise<CommandResult>;

/** The steps inside the worktree, from its creation to the pull request's URL. */
async function shipFrom(
  space: Workspace,
  parsed: readonly ShipFile[],
  ctx: StudioContext,
  step: Step,
  git: Git,
): Promise<ShipResult> {
  const { branch, worktree } = space;
  await step("worktree", {
    file: ctx.git,
    args: ["worktree", "add", "--quiet", "--no-track", "-b", branch, worktree, "origin/main"],
    cwd: ctx.root,
  });
  space.created = true;
  try {
    await symlink(join(ctx.root, "node_modules"), join(worktree, "node_modules"), "dir");
  } catch (error) {
    throw new ShipError("worktree", `node_modules: ${(error as Error).message}`);
  }

  const templates = parsed.filter((file) => file.kind === "template");
  const added: string[] = [];
  for (const file of templates) {
    const bytes = await readSource(ctx.root, file);
    if (bytes === null) {
      await step("copy", {
        file: ctx.git,
        args: ["rm", "--quiet", "--ignore-unmatch", "--", file.path],
        cwd: worktree,
      });
      continue;
    }
    try {
      await mkdir(join(worktree, "templates", file.project), { recursive: true });
      await writeFile(join(worktree, file.path), bytes);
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
  // Both caches default to folders inside node_modules, a link to the owner's (F12.2).
  await step("test", {
    file: ctx.node,
    args: [
      "node_modules/vitest/vitest.mjs",
      "run",
      "--cache=false",
      "--fsModuleCache=false",
      "test/templates.test.ts",
    ],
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
  space.keepBranch = true;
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
    throw new ShipError("pull-request", lastOutput(opened.output) || "gh printed no URL.", branch);
  }
  space.keepBranch = false;
  return { branch, url, notice: RELEASE_NOTICE };
}
