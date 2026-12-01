import { once } from "node:events";
import { request as httpRequest, type IncomingHttpHeaders, type IncomingMessage } from "node:http";
import { connect } from "node:net";
import { PassThrough } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MAX_BODY_BYTES, readJsonBody } from "../../studio/guard.ts";
import { registry } from "../../studio/routes/index.ts";
import { type RunningStudio, startStudio } from "../../studio/server.ts";
import { jsonResponse, type Route, StudioError } from "../../studio/types.ts";
import { missingScanRoot, send } from "./helpers.ts";

let calls = 0;

const read: Route = {
  method: "GET",
  path: "/probe",
  handle: () => {
    calls++;
    return jsonResponse(200, { ok: true });
  },
};

function writeRoute(method: Route["method"]): Route {
  return {
    method,
    path: "/probe",
    handle: async (request) => {
      calls++;
      const body = await request.json();
      return jsonResponse(200, { bytes: JSON.stringify(body).length });
    },
  };
}

let reportOutcome: (code: string) => void = () => {};

function nextOutcome(): Promise<string> {
  return new Promise((resolveOutcome) => {
    reportOutcome = resolveOutcome;
  });
}

/** Reads its body only after `:ms` milliseconds, then reports how the read ended. */
const slow: Route = {
  method: "PUT",
  path: "/slow/:ms",
  handle: async (request) => {
    await delay(Number(request.params.ms));
    try {
      await request.json();
      reportOutcome("read");
    } catch (error) {
      reportOutcome(error instanceof StudioError ? error.code : "other");
      throw error;
    }
    return jsonResponse(200, {});
  },
};

const routes = registry([
  [read, writeRoute("POST"), writeRoute("PUT"), writeRoute("DELETE"), slow],
]);

interface RawAnswer {
  readonly status: number;
  readonly text: string;
}

/** Writes the request bytes as given, for what `http.request` refuses to send. */
function sendRaw(port: number, raw: string): Promise<RawAnswer> {
  return new Promise((resolveRaw, rejectRaw) => {
    const socket = connect(port, "127.0.0.1");
    const chunks: Buffer[] = [];
    socket.on("data", (chunk: Buffer) => chunks.push(chunk));
    socket.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      resolveRaw({ status: Number(text.split(" ", 2)[1]), text });
    });
    socket.on("error", rejectRaw);
    socket.end(raw);
  });
}

/** A chunked body with no `Content-Length`, sent in 64 KB pieces. */
function sendChunked(
  port: number,
  headers: Record<string, string>,
  total: number,
): Promise<{ status: number; headers: IncomingHttpHeaders; body: string }> {
  return new Promise((resolveChunked, rejectChunked) => {
    const outgoing = httpRequest(
      {
        host: "127.0.0.1",
        port,
        method: "PUT",
        path: "/probe",
        headers: { ...headers, "transfer-encoding": "chunked" },
      },
      (incoming) => {
        const chunks: Buffer[] = [];
        incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
        incoming.on("end", () =>
          resolveChunked({
            status: incoming.statusCode ?? 0,
            headers: incoming.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    outgoing.on("error", rejectChunked);
    const piece = Buffer.alloc(64 * 1024, 0x20);
    let sent = 0;
    const pump = (): void => {
      while (sent < total) {
        const next = piece.subarray(0, Math.min(piece.length, total - sent));
        sent += next.length;
        if (!outgoing.write(next)) {
          outgoing.once("drain", pump);
          return;
        }
      }
      outgoing.end();
    };
    pump();
  });
}

function errorCode(body: string): string {
  return (JSON.parse(body) as { error: { code: string } }).error.code;
}

function corsHeaders(headers: IncomingHttpHeaders): string[] {
  return Object.keys(headers).filter((name) => name.startsWith("access-control-"));
}

describe("F10.1 studio request guard", () => {
  let studio: RunningStudio;
  let port: number;
  let origin: string;

  beforeAll(async () => {
    studio = await startStudio({ port: 0, scanRoots: [missingScanRoot], routes });
    port = studio.ctx.port;
    origin = studio.ctx.origin;
  });

  afterAll(async () => {
    await studio.close();
  });

  it("F10.1 answers its own Host, 127.0.0.1:<port> or localhost:<port>", async () => {
    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`]) {
      const response = await send(port, { path: "/probe", headers: { host } });
      expect(response.status, host).toBe(200);
    }
  });

  it("F10.1 refuses a foreign, port-less or other-port Host with 421 before any route", async () => {
    const before = calls;
    for (const host of [
      `evil.example:${port}`,
      "evil.example",
      "127.0.0.1",
      "localhost",
      `127.0.0.1:${port + 1}`,
      `localhost:${port}0`,
      `127.0.0.1:${port}.evil.example`,
      `LOCALHOST:${port}`,
      `[::1]:${port}`,
      `localhost.:${port}`,
      "",
    ]) {
      const response = await send(port, { path: "/probe", headers: { host } });
      expect(response.status, host).toBe(421);
      expect(errorCode(response.body), host).toBe("wrong_host");
      expect(corsHeaders(response.headers), host).toEqual([]);
    }
    const write = await send(port, {
      method: "PUT",
      path: "/probe",
      headers: { host: `evil.example:${port}` },
      body: {},
    });
    expect(write.status).toBe(421);
    expect(calls).toBe(before);
  });

  it("F10.1 refuses a missing Host, a repeated Host and a target naming another host", async () => {
    const before = calls;
    const missing10 = await sendRaw(port, "GET /probe HTTP/1.0\r\n\r\n");
    expect(missing10.status).toBe(421);
    const missing11 = await sendRaw(port, "GET /probe HTTP/1.1\r\nConnection: close\r\n\r\n");
    expect(missing11.status).toBe(400);
    const repeated = await sendRaw(
      port,
      `GET /probe HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nHost: evil.example\r\nConnection: close\r\n\r\n`,
    );
    expect(repeated.status).toBe(421);
    const absolute = await sendRaw(
      port,
      `GET http://evil.example/probe HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`,
    );
    expect(absolute.status).toBe(421);
    expect(calls).toBe(before);
  });

  it("F10.1 lets a write from its own Origin with a JSON content type through", async () => {
    for (const method of ["POST", "PUT", "DELETE"]) {
      const response = await send(port, {
        method,
        path: "/probe",
        headers: { "content-length": "7" },
        body: { a: 1 },
      });
      expect(response.status, method).toBe(200);
      expect(response.json()).toEqual({ bytes: 7 });
    }
    const charset = await send(port, {
      method: "PUT",
      path: "/probe",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: { a: 1 },
    });
    expect(charset.status).toBe(200);
    const localhostPage = await send(port, {
      method: "PUT",
      path: "/probe",
      headers: { host: `localhost:${port}`, origin: `http://localhost:${port}` },
      body: { a: 1 },
    });
    expect(localhostPage.status).toBe(200);
  });

  it("F10.1 refuses an Origin naming the other loopback address than the Host (403)", async () => {
    const before = calls;
    for (const [host, value] of [
      [`localhost:${port}`, `http://127.0.0.1:${port}`],
      [`127.0.0.1:${port}`, `http://localhost:${port}`],
    ] as const) {
      const response = await send(port, {
        method: "PUT",
        path: "/probe",
        headers: { host, origin: value },
        body: {},
      });
      expect(response.status, `${host} ${value}`).toBe(403);
      expect(errorCode(response.body)).toBe("wrong_origin");
    }
    expect(calls).toBe(before);
  });

  it("F10.1 refuses a write without Origin, with a foreign one or with null (403)", async () => {
    const before = calls;
    for (const value of [
      null,
      "null",
      "http://evil.example",
      `http://evil.example:${port}`,
      `http://127.0.0.1:${port + 1}`,
      `https://127.0.0.1:${port}`,
      `${origin}/`,
      "",
    ]) {
      for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
        const response = await send(port, {
          method,
          path: "/probe",
          headers: { origin: value, "content-length": "2" },
          body: {},
        });
        expect(response.status, `${method} ${value}`).toBe(403);
        expect(errorCode(response.body)).toBe("wrong_origin");
        expect(corsHeaders(response.headers)).toEqual([]);
      }
    }
    expect(calls).toBe(before);
  });

  it("F10.1 refuses a write with a form or other non-JSON content type (403)", async () => {
    const before = calls;
    for (const type of [
      null,
      "application/x-www-form-urlencoded",
      "multipart/form-data; boundary=EXAMPLE",
      "text/plain",
      "text/plain; application/json",
      "text/plain, application/json",
      "application/jsonx",
      "",
    ]) {
      const response = await send(port, {
        method: "POST",
        path: "/probe",
        headers: { "content-type": type },
        body: "{}",
      });
      expect(response.status, String(type)).toBe(403);
      expect(errorCode(response.body)).toBe("wrong_content_type");
    }
    expect(calls).toBe(before);
  });

  it("F10.1 never answers a CORS preflight", async () => {
    const preflight = await send(port, {
      method: "OPTIONS",
      path: "/probe",
      headers: {
        origin: "http://evil.example",
        "content-type": null,
        "access-control-request-method": "PUT",
        "access-control-request-headers": "content-type",
      },
    });
    expect(preflight.status).toBe(403);
    expect(corsHeaders(preflight.headers)).toEqual([]);
  });

  it("F10.1 lets a read through without Origin or content type", async () => {
    const response = await send(port, { path: "/probe" });
    expect(response.status).toBe(200);
  });

  it("F10.1 refuses a declared 513 KB body with 413 before the route runs", async () => {
    const before = calls;
    const body = JSON.stringify("x".repeat(513 * 1024));
    const response = await send(port, { method: "PUT", path: "/probe", body });
    expect(response.status).toBe(413);
    expect(errorCode(response.body)).toBe("body_too_large");
    expect(calls).toBe(before);
  });

  it("F10.1 accepts a body of exactly 512 KB", async () => {
    const body = JSON.stringify("x".repeat(MAX_BODY_BYTES - 2));
    expect(Buffer.byteLength(body)).toBe(MAX_BODY_BYTES);
    const response = await send(port, { method: "PUT", path: "/probe", body });
    expect(response.status).toBe(200);
    expect(response.json()).toEqual({ bytes: MAX_BODY_BYTES });
  });

  it("F10.1 stops a chunked body with 413 once it passes 512 KB, and keeps serving", async () => {
    const headers = {
      host: `127.0.0.1:${port}`,
      origin,
      "content-type": "application/json",
    };
    for (const total of [513 * 1024, 8 * 1024 * 1024]) {
      const response = await sendChunked(port, headers, total);
      expect(response.status, String(total)).toBe(413);
      expect(errorCode(response.body)).toBe("body_too_large");
    }
    const after = await send(port, { path: "/probe" });
    expect(after.status).toBe(200);
  });

  it("F10.1 rejects past the limit before the body ends, then keeps nothing of it", async () => {
    const stream = new PassThrough();
    const request = Object.assign(stream, { headers: {}, complete: false });
    const result = readJsonBody(request as unknown as IncomingMessage, 1024).catch(
      (error: unknown) => (error instanceof StudioError ? error.code : "other"),
    );
    stream.write(Buffer.alloc(1025, 0x20));
    expect(await result).toBe("body_too_large");
    expect(stream.listenerCount("data")).toBe(0);
    for (let index = 0; index < 128; index++) stream.write(Buffer.alloc(64 * 1024, 0x20));
    stream.end();
    await once(stream, "end");
    expect(stream.readableLength).toBe(0);
  });

  it("D4 answers 400 incomplete_body when the client leaves mid-body, even before the read", async () => {
    for (const ms of [0, 300]) {
      const seen = nextOutcome();
      const socket = connect(port, "127.0.0.1");
      await once(socket, "connect");
      socket.write(
        `PUT /slow/${ms} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: ${origin}\r\n` +
          'Content-Type: application/json\r\nContent-Length: 100\r\n\r\n{"a":',
      );
      await delay(20);
      socket.destroy();
      expect(await seen, `${ms} ms`).toBe("incomplete_body");
    }
  });

  it("D3 treats HEAD as a write: no Origin is a 403", async () => {
    const bare = await send(port, { method: "HEAD", path: "/probe", headers: { origin: null } });
    expect(bare.status).toBe(403);
    const own = await send(port, { method: "HEAD", path: "/probe" });
    expect(own.status).toBe(405);
  });

  it("answers 400 to a body that is not JSON or not UTF-8", async () => {
    for (const body of ["", "{", "{'a':1}", Buffer.from([0x22, 0xff, 0x22])]) {
      const response = await send(port, { method: "PUT", path: "/probe", body });
      expect(response.status, String(body)).toBe(400);
      expect(errorCode(response.body)).toBe("invalid_json");
    }
  });
});
