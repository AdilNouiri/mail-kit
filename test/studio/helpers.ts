import { execFile } from "node:child_process";
import { chmod, cp, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { type RunningStudio, type StudioOptions, startStudio } from "../../studio/server.ts";

const run = promisify(execFile);

export const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));
export const studioCss = join(repositoryRoot, "studio", "public", "studio.css");

/** The fixed clock of the studio tests: 1 Dec 2026, 09:30:00 UTC. */
export const testNow = (): Date => new Date("2026-12-01T09:30:00.000Z");

/**
 * The identity and isolation of every git command of the tests: never a git config written,
 * never the owner's global or system config read (signing, hooks, default branch).
 */
export function gitEnv(): Record<string, string> {
  return {
    GIT_AUTHOR_NAME: "Studio Test",
    GIT_AUTHOR_EMAIL: "studio-test@example.com",
    GIT_COMMITTER_NAME: "Studio Test",
    GIT_COMMITTER_EMAIL: "studio-test@example.com",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
  };
}

/**
 * A scan root that never exists: a studio started by a test never falls back to
 * `$HOME/projects`, so it never scans the owner's repositories.
 */
export const missingScanRoot = join(tmpdir(), "mail-kit-studio-no-root");

/** Variables that would point git at another repository (a hook, `rebase --exec`). */
const repositoryVariables = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_COMMON_DIR",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_NAMESPACE",
  "GIT_PREFIX",
];

export function testEnv(extra: Record<string, string> = {}): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env, ...gitEnv(), ...extra };
  for (const name of repositoryVariables) delete env[name];
  return env;
}

export async function git(cwd: string, args: readonly string[]): Promise<string> {
  const { stdout } = await run("git", [...args], { cwd, env: testEnv() });
  return stdout;
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds `studio/public/studio.css` (when it is missing, unless `force`). Several test files
 * may call it at once: each writes its own temporary file, and the rename is atomic.
 */
export async function ensureStudioCss(force = false): Promise<void> {
  if (!force && (await exists(studioCss))) return;
  const partial = `${studioCss}.${process.pid}.${Date.now()}.tmp`;
  await run(
    join(repositoryRoot, "node_modules", ".bin", "tailwindcss"),
    ["-i", "studio/styles/input.css", "-o", partial, "--minify"],
    { cwd: repositoryRoot },
  );
  await rename(partial, studioCss);
}

export interface TempRepository {
  /** The temporary folder holding `work/`, `origin.git` and `bin/`. */
  readonly dir: string;
  /** The working repository: the studio's root in tests. */
  readonly root: string;
  /** The bare repository added as `origin`, `main` pushed. */
  readonly origin: string;
  readonly cleanup: () => Promise<void>;
}

/**
 * A temporary git repository with a bare `origin`: `templates/` and `src/templates/` copied
 * from this checkout, then `files` (paths relative to the root), committed on `main` and
 * pushed.
 */
export async function makeRepository(files: Record<string, string> = {}): Promise<TempRepository> {
  const dir = await mkdtemp(join(tmpdir(), "mail-kit-studio-"));
  const root = join(dir, "work");
  const origin = join(dir, "origin.git");
  await mkdir(root);
  await git(dir, ["init", "--quiet", "--bare", "--initial-branch=main", origin]);
  await git(root, ["init", "--quiet", "--initial-branch=main"]);
  for (const folder of ["templates", join("src", "templates")]) {
    await cp(join(repositoryRoot, folder), join(root, folder), { recursive: true });
  }
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  await git(root, ["add", "--all"]);
  await git(root, ["commit", "--quiet", "--message", "test: initial registry"]);
  await git(root, ["remote", "add", "origin", origin]);
  await git(root, ["push", "--quiet", "--set-upstream", "origin", "main"]);
  return { dir, root, origin, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

export interface GhStub {
  /** Executable path, given to the studio as `ctx.gh`. */
  readonly path: string;
  /** The argument lists of every call, in order. */
  readonly calls: () => Promise<string[][]>;
}

/**
 * A `gh` replacement that records its arguments, prints `stdout` (a pull request URL by
 * default) and exits with `exitCode`.
 */
export async function makeGhStub(
  dir: string,
  options: { readonly exitCode?: number; readonly stdout?: string } = {},
): Promise<GhStub> {
  const bin = join(dir, "bin");
  await mkdir(bin, { recursive: true });
  const path = join(bin, "gh");
  const log = join(bin, "gh-calls.jsonl");
  const stdout = options.stdout ?? "https://github.com/example/mail-kit/pull/1\n";
  const script = [
    `#!${process.execPath}`,
    'const { appendFileSync } = require("node:fs");',
    `appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + "\\n");`,
    `process.stdout.write(${JSON.stringify(stdout)});`,
    `process.exit(${options.exitCode ?? 0});`,
    "",
  ].join("\n");
  await writeFile(path, script);
  await chmod(path, 0o755);
  const calls = async (): Promise<string[][]> => {
    if (!(await exists(log))) return [];
    const lines = (await readFile(log, "utf8")).split("\n").filter((line) => line !== "");
    return lines.map((line) => JSON.parse(line) as string[]);
  };
  return { path, calls };
}

export interface TestStudio {
  readonly studio: RunningStudio;
  readonly repository: TempRepository;
  readonly gh: GhStub;
  readonly port: number;
  readonly close: () => Promise<void>;
}

/**
 * The studio on a random port over a temporary repository, with the `gh` stub, the fixed
 * clock, no scan root and the test git identity in `ctx.env`.
 */
export async function startTestStudio(
  options: Partial<StudioOptions> & { readonly files?: Record<string, string> } = {},
): Promise<TestStudio> {
  await ensureStudioCss();
  const { files, ...studioOptions } = options;
  const repository = await makeRepository(files);
  const gh = await makeGhStub(repository.dir);
  const studio = await startStudio({
    root: repository.root,
    port: 0,
    scanRoots: [missingScanRoot],
    now: testNow,
    gh: gh.path,
    env: testEnv(),
    ...studioOptions,
  });
  const close = async (): Promise<void> => {
    await studio.close();
    await repository.cleanup();
  };
  return { studio, repository, gh, port: studio.ctx.port, close };
}

export interface RawRequest {
  readonly method?: string;
  readonly path: string;
  /** Replaces the defaults; `host: null` sends no `Host` header. */
  readonly headers?: Record<string, string | null>;
  /** Sent as is; an object is sent as JSON. */
  readonly body?: string | Buffer | object;
}

export interface RawResponse {
  readonly status: number;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
  readonly json: () => unknown;
}

/**
 * One request with full control of its headers (fetch would set `Host` and refuse to set
 * `Origin`). Defaults: `Host: 127.0.0.1:<port>`, and for a non-GET request the studio's
 * `Origin` and `Content-Type: application/json`, so a write passes the guard.
 */
export function send(port: number, raw: RawRequest): Promise<RawResponse> {
  const method = raw.method ?? "GET";
  const body =
    raw.body === undefined || typeof raw.body === "string" || Buffer.isBuffer(raw.body)
      ? raw.body
      : JSON.stringify(raw.body);
  const defaults: Record<string, string> = { host: `127.0.0.1:${port}` };
  if (method !== "GET") {
    defaults.origin = `http://127.0.0.1:${port}`;
    defaults["content-type"] = "application/json";
  }
  const chunked = Object.keys(raw.headers ?? {}).some(
    (name) => name.toLowerCase() === "transfer-encoding",
  );
  // Node's client frames a DELETE body with neither length nor chunks: the server would read it as the next request.
  if (body !== undefined && !chunked) defaults["content-length"] = String(Buffer.byteLength(body));
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries({ ...defaults, ...raw.headers })) {
    if (value !== null) headers[name] = value;
  }
  return new Promise((resolveResponse, rejectResponse) => {
    const outgoing = httpRequest(
      { host: "127.0.0.1", port, method, path: raw.path, headers, setHost: false },
      (incoming) => {
        const chunks: Buffer[] = [];
        incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
        incoming.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          resolveResponse({
            status: incoming.statusCode ?? 0,
            headers: incoming.headers,
            body: text,
            json: () => JSON.parse(text),
          });
        });
        incoming.on("error", rejectResponse);
      },
    );
    outgoing.on("error", rejectResponse);
    outgoing.end(body);
  });
}
