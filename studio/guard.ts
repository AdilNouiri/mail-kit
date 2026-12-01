import type { IncomingMessage } from "node:http";
import { type StudioContext, StudioError } from "./types.ts";

/** 512 KB (06-api 6.3). */
export const MAX_BODY_BYTES = 512 * 1024;

/**
 * Runs before any route (06-api 6.3, section 8): the `Host` must be `127.0.0.1:<port>` or
 * `localhost:<port>` (else 421); a non-GET request needs `Origin` equal to `ctx.origin` and
 * `Content-Type: application/json` (else 403); a declared body over `MAX_BODY_BYTES` is a
 * 413. Returns the refusal, or null to go on; never answers a CORS preflight.
 *
 * T17 stub: lets every request through. T17b writes the checks; no write route exists
 * before it (T20, T22, T23 and T24 depend on T17b).
 */
export function guard(_request: IncomingMessage, _ctx: StudioContext): StudioError | null {
  return null;
}

/**
 * Reads the request body as JSON, stopping with a 413 `StudioError` as soon as more than
 * `limit` bytes arrive (before the body is read whole), and a 400 when it is not JSON.
 */
export function readJsonBody(_request: IncomingMessage, _limit = MAX_BODY_BYTES): Promise<unknown> {
  return Promise.reject(
    new StudioError(501, "not_implemented", "Request bodies are read once T17b lands."),
  );
}
