import type { Route, StudioContext, TemplatesData } from "../types.ts";

/** `GET /api/templates`, `POST /api/scan`, `GET`, `PUT`, `DELETE /api/templates/:project/:id` (T20). */
export const routes: Route[] = [];

/**
 * The data of `GET /api/templates`, `POST /api/scan` and T22's `GET /`: the store's
 * templates with "changed" and "used by", and the last scan. Runs the scan lazily on the
 * first call, or again with `rescan`, sharing one scan through `ctx.usage`.
 */
export function templatesData(
  _ctx: StudioContext,
  _options?: { readonly rescan?: boolean },
): Promise<TemplatesData> {
  return Promise.reject(new Error("templatesData is not implemented yet (T20)."));
}
