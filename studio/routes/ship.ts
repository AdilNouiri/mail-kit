import { ship } from "../ship.ts";
import { changedFiles } from "../store.ts";
import { jsonResponse, type Route, StudioError } from "../types.ts";

/** Far above any real registry; keeps a hostile body from costing much before the 409. */
const MAX_FILES = 1000;
const MAX_PATH = 200;

function filesFrom(body: unknown): string[] {
  const files =
    typeof body === "object" && body !== null && !Array.isArray(body)
      ? (body as { readonly files?: unknown }).files
      : undefined;
  if (
    !Array.isArray(files) ||
    files.length > MAX_FILES ||
    !files.every((file) => typeof file === "string" && file.length <= MAX_PATH)
  ) {
    throw new StudioError(400, "invalid_body", "The body must be { files: string[] }.", {
      field: "files",
    });
  }
  return files as string[];
}

/** `GET` and `POST /api/ship` (T24, 06-api 6.3). */
export const routes: Route[] = [
  {
    method: "GET",
    path: "/api/ship",
    handle: async (_request, ctx) => jsonResponse(200, { files: await changedFiles(ctx) }),
  },
  {
    method: "POST",
    path: "/api/ship",
    handle: async (request, ctx) => {
      const files = filesFrom(await request.json());
      return jsonResponse(200, await ship(files, ctx));
    },
  },
];
