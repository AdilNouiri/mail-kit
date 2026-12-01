import type { IncomingMessage } from "node:http";
import { type StudioContext, StudioError } from "./types.ts";

/** 512 KB (06-api 6.3). */
export const MAX_BODY_BYTES = 512 * 1024;

/**
 * The value of a header the request carries exactly once. Node keeps only the first `Host`
 * or `Content-Type` of a request that repeats them, so a repeated one counts as absent.
 */
function single(request: IncomingMessage, name: string): string | undefined {
  let value: string | undefined;
  let count = 0;
  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    if (request.rawHeaders[index]?.toLowerCase() === name) {
      count++;
      value = request.rawHeaders[index + 1];
    }
  }
  return count === 1 ? value : undefined;
}

function isJsonType(contentType: string | undefined): boolean {
  if (contentType === undefined) return false;
  const essence = contentType.split(";", 1)[0] ?? "";
  return essence.trim().toLowerCase() === "application/json";
}

function declaredLength(request: IncomingMessage): number | undefined {
  const header = request.headers["content-length"];
  return header === undefined ? undefined : Number(header);
}

function tooLarge(limit: number): StudioError {
  return new StudioError(
    413,
    "body_too_large",
    `The request body is over ${Math.floor(limit / 1024)} KB.`,
  );
}

function incompleteBody(): StudioError {
  return new StudioError(400, "incomplete_body", "The request body ended early.");
}

/**
 * Runs before any route (06-api 6.3, section 8): the `Host` must be `127.0.0.1:<port>` or
 * `localhost:<port>` exactly, sent once, and the request target a path (else 421); a
 * non-GET request needs one `Origin` equal to `http://` + that `Host` (the studio page the
 * write comes from, at either address) and one `Content-Type` whose
 * media type is `application/json` (else 403); a declared body over `MAX_BODY_BYTES` is a
 * 413, decided before any byte of it is read. Returns the refusal, or null to go on; it
 * never adds a CORS header, so a preflight gets a plain 403.
 */
export function guard(request: IncomingMessage, ctx: StudioContext): StudioError | null {
  const host = single(request, "host");
  const target = request.url ?? "";
  if (
    (host !== `127.0.0.1:${ctx.port}` && host !== `localhost:${ctx.port}`) ||
    !target.startsWith("/")
  ) {
    return new StudioError(
      421,
      "wrong_host",
      `The studio answers only at 127.0.0.1:${ctx.port} or localhost:${ctx.port}.`,
    );
  }
  if (request.method !== "GET") {
    if (single(request, "origin") !== `http://${host}`) {
      return new StudioError(403, "wrong_origin", `A write must come from http://${host}.`);
    }
    if (!isJsonType(single(request, "content-type"))) {
      return new StudioError(403, "wrong_content_type", "A write must be application/json.");
    }
  }
  const declared = declaredLength(request);
  if (declared !== undefined && declared > MAX_BODY_BYTES) return tooLarge(MAX_BODY_BYTES);
  return null;
}

/**
 * Reads the request body as JSON, stopping with a 413 `StudioError` as soon as more than
 * `limit` bytes arrive (before the body is read whole), and a 400 when it is not JSON.
 * Past the limit nothing more is kept: the rest of the body is discarded as it arrives.
 * A request destroyed before its `end` (the client gone, even before this call) is a 400
 * `incomplete_body`, so the promise always settles.
 */
export function readJsonBody(request: IncomingMessage, limit = MAX_BODY_BYTES): Promise<unknown> {
  const declared = declaredLength(request);
  if (declared !== undefined && declared > limit) {
    request.resume();
    return Promise.reject(tooLarge(limit));
  }
  if (request.destroyed) return Promise.reject(incompleteBody());
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const stop = (): void => {
      request.off("data", onData);
      request.off("end", onEnd);
      request.off("error", onFailure);
      request.off("close", onFailure);
    };
    const onData = (chunk: Buffer): void => {
      size += chunk.length;
      if (size > limit) {
        stop();
        chunks.length = 0;
        request.resume();
        rejectBody(tooLarge(limit));
        return;
      }
      chunks.push(chunk);
    };
    const onEnd = (): void => {
      stop();
      let value: unknown;
      try {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size));
        value = JSON.parse(text);
      } catch {
        rejectBody(new StudioError(400, "invalid_json", "The request body is not valid JSON."));
        return;
      }
      resolveBody(value);
    };
    const onFailure = (): void => {
      stop();
      rejectBody(incompleteBody());
    };
    request.on("data", onData);
    request.on("end", onEnd);
    request.on("error", onFailure);
    request.on("close", onFailure);
  });
}
