import { spawn } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { connect, createServer, type Server } from "node:net";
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

describe("studio server", () => {
  let studio: TestStudio;

  beforeAll(async () => {
    studio = await startTestStudio();
  });

  afterAll(async () => {
    await studio.close();
  });

  it("listens on 127.0.0.1 and routes GET / to the list page in the layout", async () => {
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

  it("lists the registry's real templates on GET /", async () => {
    const response = await send(studio.port, { path: "/" });
    expect(response.status).toBe(200);
    expect(response.body).toContain('data-project="majordome"');
    expect(response.body).toContain('<a href="/t/majordome/magic-link"');
    expect(response.body).toContain('<h3 class="font-medium">Sign-in link</h3>');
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

  it("serves the web manifest and its icons byte for byte, linked from the layout", async () => {
    const page = await send(studio.port, { path: "/" });
    expect(page.body).toContain('<link rel="manifest" href="/manifest.webmanifest">');
    expect(page.body).toContain('<link rel="icon" href="/icon.svg" type="image/svg+xml">');
    expect(page.headers["content-security-policy"]).toContain("manifest-src 'self'");
    const manifest = await send(studio.port, { path: "/manifest.webmanifest" });
    expect(manifest.status).toBe(200);
    expect(manifest.headers["content-type"]).toBe("application/manifest+json");
    const parsed = manifest.json() as { start_url: string; icons: { src: string }[] };
    expect(parsed.start_url).toBe("/");
    const icons = [...parsed.icons.map((icon) => icon.src), "/icon-180.png"];
    for (const src of icons) {
      const response = await fetch(`${studio.studio.url}${src.slice(1)}`);
      expect(response.status, src).toBe(200);
      const expected = await readFile(join(repositoryRoot, "studio", "public", src.slice(1)));
      expect(Buffer.from(await response.arrayBuffer()).equals(expected), src).toBe(true);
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

  it("adds no route of its own to the groups", () => {
    expect(registry([[echo]])).toEqual([echo]);
    const list: Route = { method: "GET", path: "/", handle: () => htmlResponse(200, "list") };
    expect(registry([[list], [echo]])).toEqual([list, echo]);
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

describe("413 closes the connection", () => {
  const echo: Route = {
    method: "PUT",
    path: "/echo",
    handle: async (request) => jsonResponse(200, { body: await request.json() }),
  };

  /** Writes `data` on a raw socket; resolves with what came back once the server closes, or after 2 s. */
  function exchange(port: number, data: string): Promise<{ text: string; closed: boolean }> {
    return new Promise((resolveExchange) => {
      const socket = connect(port, "127.0.0.1");
      let text = "";
      const timer = setTimeout(() => {
        socket.destroy();
        resolveExchange({ text, closed: false });
      }, 2000);
      socket.on("data", (chunk: Buffer) => {
        text += chunk.toString("latin1");
      });
      socket.on("error", () => {});
      socket.on("close", () => {
        clearTimeout(timer);
        resolveExchange({ text, closed: true });
      });
      socket.write(data);
    });
  }

  function head(port: number, framing: string): string {
    return [
      "PUT /echo HTTP/1.1",
      `Host: 127.0.0.1:${port}`,
      `Origin: http://127.0.0.1:${port}`,
      "Content-Type: application/json",
      framing,
      "",
      "",
    ].join("\r\n");
  }

  it("F10.1 a declared body over the limit: 413, Connection: close, then the close", async () => {
    const studio = await startStudio({
      port: 0,
      scanRoots: [missingScanRoot],
      routes: registry([[echo]]),
    });
    try {
      const { port } = studio.ctx;
      const result = await exchange(
        port,
        `${head(port, "Content-Length: 600000")}"${"x".repeat(1024)}`,
      );
      expect(result.text).toMatch(/^HTTP\/1\.1 413 /);
      expect(result.text.toLowerCase()).toContain("\r\nconnection: close\r\n");
      expect(result.closed).toBe(true);
    } finally {
      await studio.close();
    }
  });

  it("F10.1 a chunked body past the limit: 413 and Connection: close", async () => {
    const studio = await startStudio({
      port: 0,
      scanRoots: [missingScanRoot],
      routes: registry([[echo]]),
    });
    try {
      const { port } = studio.ctx;
      const chunk = `"${"x".repeat(513 * 1024)}`;
      const data = `${head(port, "Transfer-Encoding: chunked")}${chunk.length.toString(16)}\r\n${chunk}\r\n`;
      const result = await exchange(port, data);
      expect(result.text).toMatch(/^HTTP\/1\.1 413 /);
      expect(result.text.toLowerCase()).toContain("\r\nconnection: close\r\n");
      expect(result.closed).toBe(true);
    } finally {
      await studio.close();
    }
  });

  it("F10.1 a request pipelined after a 413 never reaches its route", async () => {
    let hits = 0;
    const hit: Route = {
      method: "GET",
      path: "/hit",
      handle: async () => {
        hits++;
        return jsonResponse(200, { hit: true });
      },
    };
    const studio = await startStudio({
      port: 0,
      scanRoots: [missingScanRoot],
      routes: registry([[echo, hit]]),
    });
    try {
      const { port } = studio.ctx;
      const chunk = `"${"x".repeat(513 * 1024)}`;
      const second = [
        "GET /hit HTTP/1.1",
        `Host: 127.0.0.1:${port}`,
        `Origin: http://127.0.0.1:${port}`,
        "",
        "",
      ].join("\r\n");
      const data = `${head(port, "Transfer-Encoding: chunked")}${chunk.length.toString(16)}\r\n${chunk}\r\n0\r\n\r\n${second}`;
      const result = await exchange(port, data);
      expect(result.text).toMatch(/^HTTP\/1\.1 413 /);
      expect(result.text.match(/HTTP\/1\.1 \d{3} /g)).toHaveLength(1);
      expect(result.closed).toBe(true);
      expect(hits).toBe(0);
    } finally {
      await studio.close();
    }
  });

  it("keeps the connection open after any other answer", async () => {
    const studio = await startStudio({
      port: 0,
      scanRoots: [missingScanRoot],
      routes: registry([[echo]]),
    });
    try {
      const { port } = studio.ctx;
      const response = await send(port, { method: "PUT", path: "/echo", body: { a: 1 } });
      expect(response.status).toBe(200);
      expect(response.headers.connection).toBe("keep-alive");
    } finally {
      await studio.close();
    }
  });
});

describe("port", () => {
  it("takes the next free port when the first is in use, and fails past the range", async () => {
    // The OS may hand out 65535, which has no port above it: start one below a port known free.
    const free = await occupy();
    const first = free.port - 1;
    const taken = await occupy(first).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") return null;
      throw error;
    });
    await release(free.server);
    try {
      const studio = await startStudio({ port: first, scanRoots: [missingScanRoot] });
      expect(studio.ctx.port).toBeGreaterThan(first);
      expect(studio.ctx.port).toBeLessThanOrEqual(first + 20);
      await studio.close();
      await expect(
        startStudio({ port: first, portRange: 0, scanRoots: [missingScanRoot] }),
      ).rejects.toThrow(NoFreePortError);
    } finally {
      if (taken) await release(taken.server);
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

  // Each start costs about a second, several under load: the default 5 s is too short.
  it("exits 2 on an unknown option or a bad port", { timeout: 30_000 }, async () => {
    const cases = [["--bogus"], ["--port"], ["--port", "70000"], ["--port", "abc"]];
    const results = await Promise.all(cases.map((args) => runServer(args).exit));
    results.forEach((result, index) => {
      expect(result.code, cases[index]?.join(" ")).toBe(2);
      expect(result.stderr).toContain("usage: npm run studio");
    });
  });

  it("exits 1 with --strict-port when its port is taken", { timeout: 30_000 }, async () => {
    const taken = await occupy();
    try {
      const result = await runServer(["--port", String(taken.port), "--strict-port"]).exit;
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(`No free port from ${taken.port} to ${taken.port}`);
    } finally {
      await release(taken.server);
    }
  });

  it("prints its address, serves, and stops cleanly on SIGINT", { timeout: 30_000 }, async () => {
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

  it("send() gives a DELETE body its Content-Length, so the server reads it", async () => {
    const remove: Route = {
      method: "DELETE",
      path: "/echo",
      handle: async (request) => jsonResponse(200, { body: await request.json() }),
    };
    const studio = await startStudio({
      port: 0,
      scanRoots: [missingScanRoot],
      routes: registry([[remove]]),
    });
    try {
      const response = await send(studio.ctx.port, {
        method: "DELETE",
        path: "/echo",
        body: { a: 1 },
      });
      expect(response.status).toBe(200);
      expect(response.json()).toEqual({ body: { a: 1 } });
    } finally {
      await studio.close();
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
