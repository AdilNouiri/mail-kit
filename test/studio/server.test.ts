import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { createServer, type Server } from "node:net";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildTemplates } from "../../scripts/build-templates.ts";
import { registry } from "../../studio/routes/index.ts";
import { NoFreePortError, startStudio } from "../../studio/server.ts";
import { htmlResponse, jsonResponse, type Route, StudioError } from "../../studio/types.ts";
import { layout } from "../../studio/views/layout.ts";
import {
  ensureStudioCss,
  git,
  makeGhStub,
  makeRepository,
  missingScanRoot,
  repositoryRoot,
  send,
  startTestStudio,
  type TestStudio,
  testEnv,
} from "./helpers.ts";

function occupy(port = 0): Promise<{ server: Server; port: number }> {
  return new Promise((resolveOccupy, rejectOccupy) => {
    const server = createServer();
    server.once("error", rejectOccupy);
    server.listen(port, "127.0.0.1", () => {
      const address = server.address();
      resolveOccupy({ server, port: typeof address === "object" && address ? address.port : 0 });
    });
  });
}

function release(server: Server): Promise<void> {
  return new Promise((resolveRelease) => server.close(() => resolveRelease()));
}

describe("studio server over the stubs", () => {
  let studio: TestStudio;

  beforeAll(async () => {
    studio = await startTestStudio();
  });

  afterAll(async () => {
    await studio.close();
  });

  it("listens on 127.0.0.1 and routes GET / to the placeholder page in the layout", async () => {
    expect(studio.studio.url).toBe(`http://127.0.0.1:${studio.port}/`);
    expect(studio.studio.ctx.origin).toBe(`http://127.0.0.1:${studio.port}`);
    const response = await send(studio.port, { path: "/" });
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
    expect(response.body).toContain(
      'content="width=device-width, initial-scale=1, viewport-fit=cover"',
    );
    expect(response.body).toContain('<link rel="stylesheet" href="/studio.css">');
    expect(response.body).toContain("mail-kit studio");
    expect(response.body).toContain(">New template</a>");
  });

  it("serves /studio.css, /app.js and /list.js at their fixed paths only", async () => {
    const css = await send(studio.port, { path: "/studio.css" });
    expect(css.status).toBe(200);
    expect(css.headers["content-type"]).toBe("text/css; charset=utf-8");
    expect(css.body).toContain(".btn");
    for (const path of ["/app.js", "/list.js"]) {
      const script = await send(studio.port, { path });
      expect(script.status, path).toBe(200);
      expect(script.headers["content-type"]).toBe("text/javascript; charset=utf-8");
    }
    const malformed = await send(studio.port, { path: "//[" });
    expect(malformed.status).toBe(400);
    expect((malformed.json() as { error: { code: string } }).error.code).toBe("invalid_path");
    for (const path of [
      "/public/studio.css",
      "/studio/public/app.js",
      "/public/",
      "/studio.css/",
      "/%2e%2e/package.json",
      "/..%2fpackage.json",
      "/studio/server.ts",
    ]) {
      const response = await send(studio.port, { path });
      expect(response.status, path).toBe(404);
    }
  });

  it("answers the error shape of 06-api 6.3: 404 unknown path, 405 other method", async () => {
    const missing = await send(studio.port, { path: "/nothing" });
    expect(missing.status).toBe(404);
    expect(missing.json()).toEqual({
      error: { code: "not_found", message: "Nothing is served at /nothing." },
    });
    const patch = await send(studio.port, { method: "PATCH", path: "/" });
    expect(patch.status).toBe(405);
    expect((patch.json() as { error: { code: string } }).error.code).toBe("method_not_allowed");
    const options = await send(studio.port, { method: "OPTIONS", path: "/" });
    expect(options.status).toBe(405);
    expect(options.headers["access-control-allow-origin"]).toBeUndefined();
    expect(options.headers["access-control-allow-methods"]).toBeUndefined();
  });
});

describe("route registry", () => {
  const echo: Route = {
    method: "GET",
    path: "/t/:project/:id",
    handle: (request) => jsonResponse(200, request.params),
  };
  const failing: Route = {
    method: "PUT",
    path: "/api/templates/:project/:id",
    handle: () => {
      throw new StudioError(422, "invalid_template", "The template is not valid.", {
        field: "subject",
        details: { errors: [{ path: "templates/a/b.json", field: "subject", message: "x" }] },
      });
    },
  };
  const crashing: Route = {
    method: "GET",
    path: "/crash",
    handle: () => {
      throw new Error("secret detail");
    },
  };

  it("refuses two groups claiming the same method and path", () => {
    const other: Route = { ...echo, path: "/t/:a/:b" };
    expect(() => registry([[echo], [other]])).toThrow("Two studio routes claim GET /t/:/:.");
  });

  it("keeps the placeholder only until a group serves GET /", () => {
    expect(registry([[echo]]).some((route) => route.path === "/")).toBe(true);
    const list: Route = { method: "GET", path: "/", handle: () => htmlResponse(200, "list") };
    const routes = registry([[list], [echo]]);
    expect(routes.filter((route) => route.path === "/")).toEqual([list]);
  });

  it("decodes parameters once, turns StudioError into its body and hides other errors", async () => {
    const studio = await startStudio({
      port: 0,
      scanRoots: [missingScanRoot],
      routes: registry([[echo, failing, crashing]]),
    });
    try {
      const { port } = studio.ctx;
      const echoed = await send(port, { path: "/t/a%2Fb/magic-link" });
      expect(echoed.json()).toEqual({ project: "a/b", id: "magic-link" });
      const badEncoding = await send(port, { path: "/t/%E0%A4%A/x" });
      expect(badEncoding.status).toBe(400);
      expect((badEncoding.json() as { error: { code: string } }).error.code).toBe("invalid_path");
      expect((await send(port, { path: "/t/only-one" })).status).toBe(404);
      const invalid = await send(port, { method: "PUT", path: "/api/templates/a/b", body: {} });
      expect(invalid.status).toBe(422);
      expect(invalid.json()).toEqual({
        error: {
          code: "invalid_template",
          message: "The template is not valid.",
          field: "subject",
          errors: [{ path: "templates/a/b.json", field: "subject", message: "x" }],
        },
      });
      const crash = await send(port, { path: "/crash" });
      expect(crash.status).toBe(500);
      expect(crash.body).not.toContain("secret detail");
      expect((crash.json() as { error: { code: string } }).error.code).toBe("internal");
    } finally {
      await studio.close();
    }
  });
});

describe("port", () => {
  it("takes the next free port when the first is in use, and fails past the range", async () => {
    const taken = await occupy();
    try {
      const studio = await startStudio({ port: taken.port, scanRoots: [missingScanRoot] });
      expect(studio.ctx.port).toBeGreaterThan(taken.port);
      expect(studio.ctx.port).toBeLessThanOrEqual(taken.port + 20);
      await studio.close();
      await expect(
        startStudio({ port: taken.port, portRange: 0, scanRoots: [missingScanRoot] }),
      ).rejects.toThrow(NoFreePortError);
    } finally {
      await release(taken.server);
    }
  });
});

describe("layout", () => {
  it("escapes the title and shows the bottom tab bar unless bottomBar is false", () => {
    const page = layout('<script>"x"</script>', "<p>body</p>", {
      actions: '<button class="btn">Save</button>',
      bottomBarTop: '<button class="btn h-11 w-full">Save</button>',
      active: "new",
      script: "app",
    });
    expect(page.startsWith("<!doctype html>")).toBe(true);
    expect(page).toContain(
      "<title>&lt;script&gt;&quot;x&quot;&lt;/script&gt; · mail-kit studio</title>",
    );
    expect(page).toContain('<script type="module" src="/app.js"></script>');
    expect(page).toContain('<button class="btn">Save</button>');
    expect(page).toContain("sm:hidden");
    expect(page).toContain("pb-[env(safe-area-inset-bottom)]");
    expect(page).toMatch(/href="\/new" class="[^"]*text-primary"[^>]*aria-current="page"/);
    const bare = layout("Edit", "", { bottomBar: false });
    expect(bare).not.toContain("safe-area-inset-bottom");
    expect(bare).not.toContain("/app.js");
    expect(layout("Templates", "", { script: "list" })).toContain(
      '<script type="module" src="/list.js"></script>',
    );
  });
});

describe("npm run studio entry", () => {
  const server = join(repositoryRoot, "studio", "server.ts");

  function runServer(args: string[]): {
    exit: Promise<{ code: number | null; stdout: string; stderr: string }>;
    kill: () => void;
    firstLine: Promise<string>;
  } {
    const child = spawn(process.execPath, [server, ...args], {
      cwd: repositoryRoot,
      env: { ...testEnv(), MAIL_KIT_STUDIO_ROOTS: missingScanRoot },
    });
    let stdout = "";
    let stderr = "";
    let onLine: (line: string) => void = () => {};
    const firstLine = new Promise<string>((resolveLine) => {
      onLine = resolveLine;
    });
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
      if (stdout.includes("\n")) onLine(stdout.split("\n")[0] ?? "");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    const exit = new Promise<{ code: number | null; stdout: string; stderr: string }>(
      (resolveExit) => child.on("exit", (code) => resolveExit({ code, stdout, stderr })),
    );
    return { exit, kill: () => child.kill("SIGINT"), firstLine };
  }

  it("exits 2 on an unknown option or a bad port", async () => {
    for (const args of [["--bogus"], ["--port"], ["--port", "70000"], ["--port", "abc"]]) {
      const { exit } = runServer(args);
      const result = await exit;
      expect(result.code, args.join(" ")).toBe(2);
      expect(result.stderr).toContain("usage: npm run studio");
    }
  });

  it("prints its address, serves, and stops cleanly on SIGINT", async () => {
    await ensureStudioCss();
    const free = await occupy();
    await release(free.server);
    const running = runServer(["--port", String(free.port)]);
    let stopped = false;
    try {
      const line = await running.firstLine;
      expect(line).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
      const port = Number(new URL(line).port);
      expect((await send(port, { path: "/" })).status).toBe(200);
      running.kill();
      stopped = true;
      const result = await running.exit;
      expect(result.code).toBe(0);
    } finally {
      if (!stopped) {
        running.kill();
        await running.exit;
      }
    }
  });
});

describe("test helpers", () => {
  it("make a repository with a bare origin and a gh stub that records its arguments", async () => {
    const repository = await makeRepository({ "templates/demo/readme.txt": "x\n" });
    try {
      const remote = await git(repository.root, ["ls-remote", "origin", "main"]);
      const head = await git(repository.root, ["rev-parse", "HEAD"]);
      expect(remote.split("\t")[0]).toBe(head.trim());
      expect(await git(repository.root, ["log", "-1", "--format=%ae"])).toBe(
        "studio-test@example.com\n",
      );
      const gh = await makeGhStub(repository.dir);
      const { execFile } = await import("node:child_process");
      const output = await new Promise<string>((resolveRun, rejectRun) =>
        execFile(gh.path, ["pr", "create", "--draft"], (error, stdout) =>
          error ? rejectRun(error) : resolveRun(stdout),
        ),
      );
      expect(output).toBe("https://github.com/example/mail-kit/pull/1\n");
      expect(await gh.calls()).toEqual([["pr", "create", "--draft"]]);
    } finally {
      await repository.cleanup();
    }
  });
});

describe("build-templates", () => {
  it("verifies an empty registry with nothing to do", async () => {
    const repository = await makeRepository();
    try {
      await rm(join(repository.root, "templates"), { recursive: true, force: true });
      await rm(join(repository.root, "src", "templates"), { recursive: true, force: true });
      expect(await buildTemplates({ root: repository.root, verify: true })).toEqual({
        errors: [],
        modules: [],
      });
    } finally {
      await repository.cleanup();
    }
  });
});
