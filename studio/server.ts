import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { guard, readJsonBody } from "./guard.ts";
import { routes as registeredRoutes } from "./routes/index.ts";
import {
  jsonResponse,
  type Route,
  type StudioContext,
  StudioError,
  type StudioRequest,
  type StudioResponse,
} from "./types.ts";

export const DEFAULT_PORT = 4870;
/** `npm run studio` tries `port` to `port + PORT_RANGE` (06-api 6.2). */
export const PORT_RANGE = 20;

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));

/** The only files served from disk: fixed paths, no directory listing. */
const staticFiles: Readonly<Record<string, { file: URL; type: string; binary?: true }>> = {
  "/studio.css": {
    file: new URL("./public/studio.css", import.meta.url),
    type: "text/css; charset=utf-8",
  },
  "/app.js": {
    file: new URL("./public/app.js", import.meta.url),
    type: "text/javascript; charset=utf-8",
  },
  "/list.js": {
    file: new URL("./public/list.js", import.meta.url),
    type: "text/javascript; charset=utf-8",
  },
  "/manifest.webmanifest": {
    file: new URL("./public/manifest.webmanifest", import.meta.url),
    type: "application/manifest+json",
  },
  "/icon.svg": {
    file: new URL("./public/icon.svg", import.meta.url),
    type: "image/svg+xml",
  },
  "/icon-180.png": {
    file: new URL("./public/icon-180.png", import.meta.url),
    type: "image/png",
    binary: true,
  },
  "/icon-192.png": {
    file: new URL("./public/icon-192.png", import.meta.url),
    type: "image/png",
    binary: true,
  },
  "/icon-512.png": {
    file: new URL("./public/icon-512.png", import.meta.url),
    type: "image/png",
    binary: true,
  },
  "/icon-maskable-512.png": {
    file: new URL("./public/icon-maskable-512.png", import.meta.url),
    type: "image/png",
    binary: true,
  },
};

/** The viewer's `iframe` (`srcdoc`) inherits this policy, so mail styles and https images stay allowed. */
const defaultHeaders: Readonly<Record<string, string>> = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self' https:; connect-src 'self'; frame-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

export interface StudioOptions {
  /** The repository holding `templates/`; default this checkout. */
  readonly root?: string;
  /** The first port tried; 0 lets the system pick one (tests). Default 4870. */
  readonly port?: number;
  /** How many ports after `port` are tried; default 20. */
  readonly portRange?: number;
  /** Default: `MAIL_KIT_STUDIO_ROOTS` of `env`, else `$HOME/projects`. */
  readonly scanRoots?: readonly string[];
  readonly now?: () => Date;
  readonly git?: string;
  readonly gh?: string;
  readonly node?: string;
  /** Default `process.env`. */
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** Default the registry of studio/routes/index.ts. */
  readonly routes?: readonly Route[];
}

export interface RunningStudio {
  readonly ctx: StudioContext;
  /** `http://127.0.0.1:<port>/` */
  readonly url: string;
  readonly close: () => Promise<void>;
}

export class NoFreePortError extends Error {
  override readonly name = "NoFreePortError";
}

export function scanRootsFrom(env: Readonly<Record<string, string | undefined>>): string[] {
  const value = env.MAIL_KIT_STUDIO_ROOTS;
  if (value === undefined || value.trim() === "") return [resolve(homedir(), "projects")];
  return value
    .split(":")
    .filter((entry) => entry !== "")
    .map((entry) => resolve(entry));
}

interface Match {
  readonly route: Route;
  readonly params: Record<string, string>;
}

/** Finds the route for a path; a matching path with another method returns `allowed`. */
function match(
  routes: readonly Route[],
  method: string,
  pathname: string,
): Match | { allowed: true } | null {
  const segments = pathname.split("/");
  let allowed = false;
  for (const route of routes) {
    const pattern = route.path.split("/");
    if (pattern.length !== segments.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    for (let index = 0; index < pattern.length && ok; index++) {
      const part = pattern[index] ?? "";
      const segment = segments[index] ?? "";
      if (part.startsWith(":")) {
        if (segment === "") ok = false;
        else {
          try {
            params[part.slice(1)] = decodeURIComponent(segment);
          } catch {
            throw new StudioError(400, "invalid_path", "The path is not valid percent-encoding.");
          }
        }
      } else if (part !== segment) ok = false;
    }
    if (!ok) continue;
    if (route.method === method) return { route, params };
    allowed = true;
  }
  return allowed ? { allowed: true } : null;
}

/**
 * How long a 413 waits between its last byte and the close. A client still sending gets a
 * reset once the socket closes, which can drop the answer it has not read yet (Go's
 * net/http waits 500 ms too, its `rstAvoidanceDelay`).
 */
const CLOSE_DELAY_MS = 500;

/** A route's answer, or a static file's, whose body may be bytes (the icons). */
type Answer = Omit<StudioResponse, "body"> & { readonly body?: string | Uint8Array };

function send(response: ServerResponse, answer: Answer): void {
  const headers: Record<string, string> = { ...defaultHeaders, ...answer.headers };
  if (answer.status !== 413) {
    response.writeHead(answer.status, headers);
    response.end(answer.body);
    return;
  }
  // A kept-alive connection makes Node read and discard the rest of the refused body.
  const body = answer.body ?? "";
  headers.Connection = "close";
  headers["Content-Length"] = String(Buffer.byteLength(body));
  response.writeHead(answer.status, headers);
  response.write(body);
  setTimeout(() => response.end(), CLOSE_DELAY_MS).unref();
}

function errorResponse(error: StudioError): StudioResponse {
  return jsonResponse(error.status, error.toBody());
}

async function serveStatic(pathname: string): Promise<Answer | null> {
  const entry = staticFiles[pathname];
  if (!entry) return null;
  try {
    const body = entry.binary ? await readFile(entry.file) : await readFile(entry.file, "utf8");
    return { status: 200, headers: { "Content-Type": entry.type }, body };
  } catch {
    throw new StudioError(
      404,
      "not_found",
      `${pathname} is missing: run npm run build:studio-css, or npm run studio.`,
    );
  }
}

async function handle(
  request: IncomingMessage,
  ctx: StudioContext,
  routes: readonly Route[],
): Promise<Answer> {
  const refusal = guard(request, ctx);
  if (refusal) return errorResponse(refusal);
  const method = request.method ?? "GET";
  let url: URL;
  try {
    url = new URL(request.url ?? "/", ctx.origin);
  } catch {
    throw new StudioError(400, "invalid_path", "The request target is not a valid path.");
  }
  if (method === "GET") {
    const file = await serveStatic(url.pathname);
    if (file) return file;
  }
  const found = match(routes, method, url.pathname);
  if (found === null) {
    throw new StudioError(404, "not_found", `Nothing is served at ${url.pathname}.`);
  }
  if ("allowed" in found) {
    throw new StudioError(405, "method_not_allowed", `${method} is not allowed here.`);
  }
  let body: Promise<unknown> | undefined;
  const studioRequest: StudioRequest = {
    method: found.route.method,
    url,
    params: found.params,
    headers: request.headers,
    json: () => {
      body ??= readJsonBody(request);
      return body;
    },
  };
  return found.route.handle(studioRequest, ctx);
}

function listen(server: Server, port: number): Promise<number> {
  return new Promise((resolveListen, rejectListen) => {
    const onError = (error: Error): void => {
      server.off("listening", onListening);
      rejectListen(error);
    };
    const onListening = (): void => {
      server.off("error", onError);
      const address = server.address();
      resolveListen(typeof address === "object" && address ? address.port : port);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, "127.0.0.1");
  });
}

/** Binds `127.0.0.1` on the first free port from `port` to `port + portRange`. */
export async function startStudio(options: StudioOptions = {}): Promise<RunningStudio> {
  const env = options.env ?? process.env;
  const routes = options.routes ?? registeredRoutes;
  let ctx: StudioContext | undefined;
  // A pipelined request can be parsed in the same chunk as the refused body before its 413
  // is known, so each request of a connection waits for the answer to the one before it.
  const previousAnswer = new WeakMap<Socket, Promise<void>>();
  const refused = new WeakSet<Socket>();
  const server = createServer((request, response) => {
    if (!ctx) return;
    const context = ctx;
    const socket = request.socket;
    const answered = (previousAnswer.get(socket) ?? Promise.resolve())
      .then(async () => {
        // No answer: the 413's close ends the connection.
        if (refused.has(socket)) return;
        const answer = await handle(request, context, routes).catch((error: unknown) => {
          if (error instanceof StudioError) return errorResponse(error);
          console.error(error);
          return errorResponse(new StudioError(500, "internal", "The studio failed; see its log."));
        });
        if (answer.status === 413) refused.add(socket);
        send(response, answer);
      })
      .catch((error: unknown) => {
        console.error(error);
        response.destroy();
      });
    previousAnswer.set(socket, answered);
  });
  const first = options.port ?? DEFAULT_PORT;
  const last = first === 0 ? 0 : Math.min(first + (options.portRange ?? PORT_RANGE), 65535);
  let port: number | undefined;
  for (let candidate = first; candidate <= last && port === undefined; candidate++) {
    try {
      port = await listen(server, candidate);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "EADDRINUSE" && code !== "EACCES") throw error;
    }
  }
  if (port === undefined) {
    throw new NoFreePortError(`No free port from ${first} to ${last} on 127.0.0.1.`);
  }
  const origin = `http://127.0.0.1:${port}`;
  ctx = {
    root: resolve(options.root ?? repositoryRoot),
    scanRoots: options.scanRoots ?? scanRootsFrom(env),
    usage: { last: null, running: null },
    now: options.now ?? (() => new Date()),
    git: options.git ?? "git",
    gh: options.gh ?? "gh",
    node: options.node ?? process.execPath,
    env,
    port,
    origin,
  };
  const close = (): Promise<void> =>
    new Promise((resolveClose, rejectClose) => {
      server.close((error) => (error ? rejectClose(error) : resolveClose()));
      server.closeAllConnections();
    });
  return { ctx, url: `${origin}/`, close };
}

const usage = "usage: npm run studio [-- --port <n>] [--strict-port]";

/**
 * The `npm run studio` command: exit 2 on a bad option, 1 when no port is free.
 * `--strict-port` fails rather than move to another port, so links to the port keep working.
 */
export async function main(argv: readonly string[]): Promise<number> {
  let port = DEFAULT_PORT;
  let portRange = PORT_RANGE;
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index] ?? "";
    if (arg === "--strict-port") {
      portRange = 0;
      continue;
    }
    const value =
      arg === "--port" ? argv[++index] : arg.startsWith("--port=") ? arg.slice(7) : null;
    if (value === null || value === undefined || !/^[1-9][0-9]{0,4}$/.test(value)) {
      console.error(usage);
      return 2;
    }
    port = Number(value);
    if (port > 65535) {
      console.error(usage);
      return 2;
    }
  }
  let studio: RunningStudio;
  try {
    studio = await startStudio({ port, portRange });
  } catch (error) {
    if (error instanceof NoFreePortError) {
      console.error(error.message);
      return 1;
    }
    throw error;
  }
  console.log(studio.url);
  await new Promise<void>((resolveStop) => {
    const stop = (): void => resolveStop();
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  await studio.close();
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)));
}
