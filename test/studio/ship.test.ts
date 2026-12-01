import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routes } from "../../studio/routes/ship.ts";
import { branchName, commitTitle, RELEASE_NOTICE, ShipError, ship } from "../../studio/ship.ts";
import {
  type ShipResult,
  type StudioContext,
  StudioError,
  type StudioRequest,
} from "../../studio/types.ts";
import {
  type GhStub,
  git,
  makeGhStub,
  missingScanRoot,
  repositoryRoot,
  testEnv,
  testNow,
} from "./helpers.ts";

// T20's `changedFiles` is still T17's stub on this branch: fall back to the same listing
// (`git status` of the two folders) only while the real one says it is not implemented.
vi.mock("../../studio/store.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../studio/store.ts")>();
  const { execFile: exec } = await import("node:child_process");
  const { promisify: toPromise } = await import("node:util");
  const run = toPromise(exec);
  return {
    ...actual,
    changedFiles: async (ctx: Parameters<typeof actual.changedFiles>[0]) => {
      try {
        return await actual.changedFiles(ctx);
      } catch (error) {
        if (!(error instanceof Error && error.message.includes("not implemented yet (T20)"))) {
          throw error;
        }
        const args = ["status", "--porcelain=v1", "-z", "--untracked-files=all"];
        const { stdout } = await run(ctx.git, [...args, "--", "templates", "src/templates"], {
          cwd: ctx.root,
          env: ctx.env,
        });
        return stdout
          .split("\0")
          .filter((entry) => entry !== "")
          .map((entry) => entry.slice(3))
          .sort();
      }
    },
  };
});

const run = promisify(execFile);

/** A stand-in for the worktree's own `build-templates`: one module per project, `--verify`. */
const buildScript = `import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
const verify = process.argv.includes("--verify");
const wanted = new Map();
for (const project of existsSync("templates") ? readdirSync("templates").sort() : []) {
  const ids = [];
  for (const name of readdirSync(\`templates/\${project}\`).sort()) {
    const path = \`templates/\${project}/\${name}\`;
    try {
      ids.push(JSON.parse(readFileSync(path, "utf8")).id);
    } catch {
      console.error(\`\${path}: not valid JSON\`);
      process.exit(1);
    }
  }
  if (ids.length > 0) wanted.set(\`src/templates/\${project}.ts\`, \`export const ids = \${JSON.stringify(ids)};\\n\`);
}
let stale = 0;
const present = existsSync("src/templates") ? readdirSync("src/templates") : [];
for (const path of present.map((name) => \`src/templates/\${name}\`)) {
  if (wanted.has(path)) continue;
  if (verify) { console.error(\`stale: \${path}\`); stale++; } else rmSync(path);
}
for (const [path, content] of wanted) {
  if (existsSync(path) && readFileSync(path, "utf8") === content) continue;
  if (verify) { console.error(\`stale: \${path}\`); stale++; continue; }
  mkdirSync("src/templates", { recursive: true });
  writeFileSync(path, content);
}
process.exit(stale > 0 ? 1 : 0);
`;

/** A stand-in for F9.7's template tests: a subject containing "broken" fails. */
const templateTest = `import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("every template subject is ready", () => {
  for (const project of readdirSync("templates")) {
    for (const name of readdirSync(\`templates/\${project}\`)) {
      const template = JSON.parse(readFileSync(\`templates/\${project}/\${name}\`, "utf8"));
      expect(template.subject, \`\${project}/\${name}\`).not.toMatch(/broken/);
    }
  }
});
`;

function template(id: string, subject: string): string {
  return `${JSON.stringify({ id, subject }, null, 2)}\n`;
}

interface Fixture {
  readonly dir: string;
  readonly root: string;
  readonly origin: string;
  readonly gh: GhStub;
  readonly ctx: StudioContext;
}

const fixtures: string[] = [];

afterEach(async () => {
  for (const dir of fixtures.splice(0)) await rm(dir, { recursive: true, force: true });
});

async function write(root: string, path: string, content: string): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), content);
}

/**
 * A temporary repository with a bare `origin` holding its own build script and template
 * test, two templates of the project `shop` and their module, `node_modules` linked to this
 * checkout's; the studio context points at it with the `gh` stub.
 */
async function makeFixture(gh?: (dir: string) => Promise<GhStub>): Promise<Fixture> {
  const dir = await mkdtemp(join(tmpdir(), "mail-kit-ship-test-"));
  fixtures.push(dir);
  const root = join(dir, "work");
  const origin = join(dir, "origin.git");
  await mkdir(root);
  await git(dir, ["init", "--quiet", "--bare", "--initial-branch=main", origin]);
  await git(root, ["init", "--quiet", "--initial-branch=main"]);
  const files: Record<string, string> = {
    "package.json": `${JSON.stringify({ private: true, type: "module" })}\n`,
    ".gitignore": "node_modules\n",
    "README.md": "# Registry\n",
    "scripts/build-templates.ts": buildScript,
    "test/templates.test.ts": templateTest,
    "templates/shop/receipt.json": template("receipt", "Your receipt"),
    "templates/shop/welcome.json": template("welcome", "Welcome"),
  };
  for (const [path, content] of Object.entries(files)) await write(root, path, content);
  await run(process.execPath, ["scripts/build-templates.ts"], { cwd: root, env: testEnv() });
  await symlink(join(repositoryRoot, "node_modules"), join(root, "node_modules"), "dir");
  await git(root, ["add", "--all"]);
  await git(root, ["commit", "--quiet", "--message", "test: initial registry"]);
  await git(root, ["remote", "add", "origin", origin]);
  await git(root, ["push", "--quiet", "origin", "main"]);
  const stub = gh ? await gh(dir) : await makeGhStub(dir);
  const ctx: StudioContext = {
    root,
    scanRoots: [missingScanRoot],
    usage: { last: null, running: null },
    now: testNow,
    git: "git",
    gh: stub.path,
    node: process.execPath,
    env: testEnv(),
    port: 0,
    origin: "http://127.0.0.1:0",
  };
  return { dir, root, origin, gh: stub, ctx };
}

/** A `gh` that signs in but fails `gh pr create`, as GitHub refusing the pull request. */
async function failingPrStub(dir: string): Promise<GhStub> {
  const bin = join(dir, "bin-failing-pr");
  await mkdir(bin);
  const path = join(bin, "gh");
  const log = join(bin, "gh-calls.jsonl");
  await writeFile(
    path,
    [
      `#!${process.execPath}`,
      'const { appendFileSync } = require("node:fs");',
      `appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + "\\n");`,
      'if (process.argv[2] === "pr") { process.stderr.write("GraphQL: refused by the test stub\\n"); process.exit(1); }',
      'process.stdout.write("Logged in to github.com\\n");',
      "",
    ].join("\n"),
  );
  await chmod(path, 0o755);
  const calls = async (): Promise<string[][]> =>
    (await readFile(log, "utf8"))
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => JSON.parse(line) as string[]);
  return { path, calls };
}

/** What ship must leave as it was in the owner's checkout (F12.2, decision 19). */
async function ownerState(root: string): Promise<Record<string, string>> {
  return {
    status: await git(root, ["status", "--porcelain=v1", "--untracked-files=all"]),
    head: await git(root, ["rev-parse", "HEAD"]),
    branch: await git(root, ["symbolic-ref", "HEAD"]),
    stash: await git(root, ["stash", "list"]),
    config: await readFile(join(root, ".git", "config"), "utf8"),
    readme: await readFile(join(root, "README.md"), "utf8"),
  };
}

async function studioBranches(repository: string): Promise<string> {
  return git(repository, ["for-each-ref", "--format=%(refname)", "refs/heads/studio"]);
}

async function worktrees(root: string): Promise<number> {
  const list = await git(root, ["worktree", "list", "--porcelain"]);
  return list.split("\n").filter((line) => line.startsWith("worktree ")).length;
}

async function changed(fixture: Fixture): Promise<string[]> {
  const answer = await getRoute().handle(request("GET"), fixture.ctx);
  return (JSON.parse(answer.body ?? "{}") as { files: string[] }).files;
}

function request(method: "GET" | "POST", body?: unknown): StudioRequest {
  return {
    method,
    url: new URL("http://127.0.0.1:4870/api/ship"),
    params: {},
    headers: {},
    json: () => Promise.resolve(body),
  };
}

function getRoute() {
  const route = routes.find((candidate) => candidate.method === "GET");
  if (!route) throw new Error("GET /api/ship is missing.");
  return route;
}

function postRoute() {
  const route = routes.find((candidate) => candidate.method === "POST");
  if (!route) throw new Error("POST /api/ship is missing.");
  return route;
}

async function shipError(promise: Promise<unknown>): Promise<ShipError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ShipError);
  return error as ShipError;
}

const branch = "studio/20261201-093000";

describe("ship (F12)", { timeout: 60_000 }, () => {
  it("F12.1: ships the changed templates as a draft pull request through POST /api/ship", async () => {
    const fixture = await makeFixture();
    await write(fixture.root, "templates/shop/welcome.json", template("welcome", "Welcome aboard"));
    await write(
      fixture.root,
      "templates/shop/reset.json",
      template("reset", "Reset your password"),
    );
    const files = await changed(fixture);
    expect(files).toEqual(["templates/shop/reset.json", "templates/shop/welcome.json"]);

    const answer = await postRoute().handle(request("POST", { files }), fixture.ctx);
    expect(answer.status).toBe(200);
    const result = JSON.parse(answer.body ?? "{}") as ShipResult;
    expect(result).toEqual({
      branch,
      url: "https://github.com/example/mail-kit/pull/1",
      notice: RELEASE_NOTICE,
    });

    const log = await git(fixture.origin, ["log", "-1", "--format=%s%n%ae", branch]);
    expect(log).toBe("feat(templates): reset, welcome\nstudio-test@example.com\n");
    const parent = await git(fixture.origin, ["rev-parse", `${branch}^`]);
    expect(parent).toBe(await git(fixture.origin, ["rev-parse", "main"]));
    const names = await git(fixture.origin, ["diff", "--name-status", "main", branch]);
    expect(names.trim().split("\n")).toEqual([
      "M\tsrc/templates/shop.ts",
      "A\ttemplates/shop/reset.json",
      "M\ttemplates/shop/welcome.json",
    ]);
    expect(await git(fixture.origin, ["show", `${branch}:src/templates/shop.ts`])).toBe(
      'export const ids = ["receipt","reset","welcome"];\n',
    );

    const calls = await fixture.gh.calls();
    expect(calls[0]).toEqual(["auth", "status"]);
    expect(calls[1]?.slice(0, 9)).toEqual([
      "pr",
      "create",
      "--draft",
      "--base",
      "main",
      "--head",
      branch,
      "--title",
      "feat(templates): reset, welcome",
    ]);
    expect(calls[1]?.[9]).toBe("--body");
    const body = calls[1]?.[10] ?? "";
    expect(body).toContain("- `templates/shop/reset.json`");
    expect(body).toContain("- `templates/shop/welcome.json`");
    expect(body).toContain(RELEASE_NOTICE);
    expect(calls).toHaveLength(2);

    expect(await worktrees(fixture.root)).toBe(1);
    expect(await studioBranches(fixture.root)).toBe("");
  });

  it("F12.2: commits only template files and leaves the owner's working tree untouched", async () => {
    const fixture = await makeFixture();
    await write(fixture.root, "templates/shop/receipt.json", template("receipt", "Your order"));
    await write(fixture.root, "README.md", "# Registry, edited by the owner\n");
    await write(fixture.root, "notes.txt", "untracked work of the owner\n");
    await write(fixture.root, "scripts/extra.ts", "export {};\n");
    await git(fixture.root, ["add", "scripts/extra.ts"]);
    const before = await ownerState(fixture.root);

    const result = await ship(await changed(fixture), fixture.ctx);

    expect(result.branch).toBe(branch);
    expect(await ownerState(fixture.root)).toEqual(before);
    const names = await git(fixture.origin, ["diff", "--name-only", "main", branch]);
    // The subject alone changed, so the rebuilt module (ids only) is the same.
    expect(names).toBe("templates/shop/receipt.json\n");
    expect(await git(fixture.origin, ["show", `${branch}:README.md`])).toBe("# Registry\n");
  });

  it("ships a deleted template: removed with git rm and its module rebuilt", async () => {
    const fixture = await makeFixture();
    await unlink(join(fixture.root, "templates/shop/receipt.json"));
    const files = await changed(fixture);
    expect(files).toEqual(["templates/shop/receipt.json"]);

    await ship(files, fixture.ctx);

    expect(await git(fixture.origin, ["log", "-1", "--format=%s", branch])).toBe(
      "feat(templates): receipt\n",
    );
    const names = await git(fixture.origin, ["diff", "--name-status", "main", branch]);
    expect(names.trim().split("\n")).toEqual([
      "M\tsrc/templates/shop.ts",
      "D\ttemplates/shop/receipt.json",
    ]);
    expect(await git(fixture.origin, ["show", `${branch}:src/templates/shop.ts`])).toBe(
      'export const ids = ["welcome"];\n',
    );
  });

  it("F12.3: a failing check pushes nothing and removes the worktree and the branch", async () => {
    const fixture = await makeFixture();
    await write(fixture.root, "templates/shop/welcome.json", template("welcome", "A broken one"));

    const error = await shipError(ship(await changed(fixture), fixture.ctx));

    expect(error.step).toBe("test");
    expect(error.status).toBe(500);
    const body = error.toBody().error;
    expect(body.code).toBe("ship_failed");
    expect(body.step).toBe("test");
    expect(String(body.output)).toContain("every template subject is ready");
    expect(body.branch).toBeUndefined();
    expect(await studioBranches(fixture.origin)).toBe("");
    expect(await studioBranches(fixture.root)).toBe("");
    expect(await worktrees(fixture.root)).toBe(1);
    expect((await fixture.gh.calls()).map((call) => call[0])).toEqual(["auth"]);
  });

  it("F12.3: a template the build refuses stops at the build step", async () => {
    const fixture = await makeFixture();
    await write(fixture.root, "templates/shop/welcome.json", "{ not json");

    const error = await shipError(ship(await changed(fixture), fixture.ctx));

    expect(error.step).toBe("build");
    expect(error.toBody().error.output).toBe("templates/shop/welcome.json: not valid JSON");
    expect(await studioBranches(fixture.origin)).toBe("");
    expect(await studioBranches(fixture.root)).toBe("");
    expect(await worktrees(fixture.root)).toBe(1);
  });

  it("F12.3: without a gh sign-in nothing is fetched, created or pushed", async () => {
    const fixture = await makeFixture((dir) =>
      makeGhStub(dir, { exitCode: 1, stdout: "You are not logged into any GitHub hosts.\n" }),
    );
    await write(fixture.root, "templates/shop/welcome.json", template("welcome", "Hello"));

    const error = await shipError(ship(await changed(fixture), fixture.ctx));

    expect(error.step).toBe("pull-request");
    expect(error.toBody().error.output).toBe("You are not logged into any GitHub hosts.");
    expect(await fixture.gh.calls()).toEqual([["auth", "status"]]);
    expect(await studioBranches(fixture.origin)).toBe("");
    expect(await studioBranches(fixture.root)).toBe("");
    expect(await worktrees(fixture.root)).toBe(1);
  });

  it("F12.3: without an origin remote it stops at the fetch step", async () => {
    const fixture = await makeFixture();
    await git(fixture.root, ["remote", "remove", "origin"]);
    await write(fixture.root, "templates/shop/welcome.json", template("welcome", "Hello"));
    const files = await changed(fixture);

    const first = ship(files, fixture.ctx);
    // A second ship of the same checkout while the first runs is refused at once.
    await expect(ship(files, fixture.ctx)).rejects.toMatchObject({
      status: 409,
      code: "ship_running",
    });
    const error = await shipError(first);

    expect(error.step).toBe("fetch");
    expect(error.toBody().error.output).toMatch(/origin/);
    expect(await studioBranches(fixture.root)).toBe("");
    expect(await studioBranches(fixture.origin)).toBe("");
    expect(await worktrees(fixture.root)).toBe(1);
  });

  it("a push refused after the commit keeps the local branch and names it", async () => {
    const fixture = await makeFixture();
    const hook = join(fixture.origin, "hooks", "pre-receive");
    await writeFile(hook, "#!/bin/sh\necho 'refused by the test hook' >&2\nexit 1\n");
    await chmod(hook, 0o755);
    await write(fixture.root, "templates/shop/welcome.json", template("welcome", "Hello"));

    const error = await shipError(ship(await changed(fixture), fixture.ctx));

    expect(error.step).toBe("push");
    const body = error.toBody().error;
    expect(body.branch).toBe(branch);
    expect(String(body.output)).toContain("refused by the test hook");
    expect(await studioBranches(fixture.root)).toBe(`refs/heads/${branch}\n`);
    expect(await git(fixture.root, ["log", "-1", "--format=%s", branch])).toBe(
      "feat(templates): welcome\n",
    );
    expect(await studioBranches(fixture.origin)).toBe("");
    expect(await worktrees(fixture.root)).toBe(1);
    expect((await fixture.gh.calls()).map((call) => call[0])).toEqual(["auth"]);
  });

  it("gh failing after the push keeps the local branch and names it", async () => {
    const fixture = await makeFixture(failingPrStub);
    await write(fixture.root, "templates/shop/welcome.json", template("welcome", "Hello"));

    const error = await shipError(ship(await changed(fixture), fixture.ctx));

    expect(error.step).toBe("pull-request");
    const body = error.toBody().error;
    expect(body.branch).toBe(branch);
    expect(body.output).toBe("GraphQL: refused by the test stub");
    expect(await studioBranches(fixture.root)).toBe(`refs/heads/${branch}\n`);
    expect(await studioBranches(fixture.origin)).toBe(`refs/heads/${branch}\n`);
    expect(await worktrees(fixture.root)).toBe(1);
  });

  it("refuses a list that differs from the changed files, and an empty change", async () => {
    const fixture = await makeFixture();
    await expect(ship([], fixture.ctx)).rejects.toMatchObject({
      status: 409,
      code: "nothing_to_ship",
    });
    await write(fixture.root, "templates/shop/welcome.json", template("welcome", "Hello"));
    for (const files of [
      [],
      ["templates/shop/welcome.json", "package.json"],
      ["templates/shop/../../package.json"],
    ]) {
      await expect(ship(files, fixture.ctx)).rejects.toMatchObject({
        status: 409,
        code: "conflict",
      });
    }
    expect(await fixture.gh.calls()).toEqual([]);
  });

  it("refuses a changed file that is not a template or a module", async () => {
    const fixture = await makeFixture();
    await write(fixture.root, "templates/shop/notes.txt", "not a template\n");

    const error = await shipError(ship(await changed(fixture), fixture.ctx));

    expect(error.step).toBe("files");
    expect(error.toBody().error.output).toBe(
      "Not a template file or module: templates/shop/notes.txt",
    );
    expect(await fixture.gh.calls()).toEqual([]);
  });

  it("refuses a template that is a symbolic link, so no file outside the registry is pushed", async () => {
    const fixture = await makeFixture();
    await writeFile(join(fixture.dir, "outside.json"), template("welcome", "EXAMPLE-TOKEN-1234"));
    await unlink(join(fixture.root, "templates/shop/welcome.json"));
    await symlink(
      join(fixture.dir, "outside.json"),
      join(fixture.root, "templates/shop/welcome.json"),
    );

    const error = await shipError(ship(await changed(fixture), fixture.ctx));

    expect(error.step).toBe("copy");
    expect(error.toBody().error.output).toBe("templates/shop/welcome.json is not a regular file.");
    expect(await studioBranches(fixture.origin)).toBe("");
    expect(await studioBranches(fixture.root)).toBe("");
    expect(await worktrees(fixture.root)).toBe(1);
  });
});

describe("/api/ship routes (06-api 6.3)", () => {
  it("GET answers the changed template files", async () => {
    const fixture = await makeFixture();
    expect(await changed(fixture)).toEqual([]);
    await write(fixture.root, "templates/shop/welcome.json", template("welcome", "Hello"));
    expect(await changed(fixture)).toEqual(["templates/shop/welcome.json"]);
  });

  it("POST refuses a body that is not { files: string[] }", async () => {
    const fixture = await makeFixture();
    for (const body of [
      null,
      [],
      "files",
      {},
      { files: "x" },
      { files: [1] },
      { files: ["a".repeat(201)] },
    ]) {
      const error = await Promise.resolve(
        postRoute().handle(request("POST", body), fixture.ctx),
      ).then(
        () => null,
        (reason: unknown) => reason,
      );
      expect(error).toBeInstanceOf(StudioError);
      expect(error).toMatchObject({ status: 400, code: "invalid_body", field: "files" });
    }
  });
});

describe("ship names", () => {
  it("names the branch from the clock in UTC", () => {
    expect(branchName(testNow())).toBe(branch);
    expect(branchName(new Date("2027-03-04T05:06:07Z"))).toBe("studio/20270304-050607");
  });

  it("cuts a long title with the count of the ids left out", () => {
    expect(commitTitle(["magic-link"])).toBe("feat(templates): magic-link");
    const ids = Array.from({ length: 12 }, (_, index) => `template-number-${index + 10}`);
    const title = commitTitle(ids);
    expect(title.length).toBeLessThanOrEqual(100);
    expect(title).toMatch(/^feat\(templates\): template-number-10, .* and \d+ more$/);
  });
});
