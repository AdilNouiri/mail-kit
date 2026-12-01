import type { StoreContext, StoredTemplate } from "./types.ts";

// Every function checks `project` and `id` against section 4.5's patterns before it builds
// a path, then that the resolved path stays inside `<root>/templates/` (section 8), and
// throws `StudioError` for a refusal: 400 `invalid_path`, 404 `not_found`, 409 `conflict`,
// 422 `invalid_template` with `details.errors` (the `TemplateCheckError` list).

/**
 * Every `templates/<project>/<id>.json`, sorted by project then id. A file that fails
 * `checkTemplate` throws a 500 `invalid_template` naming it.
 */
export function listTemplates(_ctx: StoreContext): Promise<StoredTemplate[]> {
  return Promise.reject(new Error("listTemplates is not implemented yet (T20)."));
}

/** One template with the SHA-256 of its bytes; 404 when the file does not exist. */
export function readTemplate(
  _ctx: StoreContext,
  _project: string,
  _id: string,
): Promise<StoredTemplate> {
  return Promise.reject(new Error("readTemplate is not implemented yet (T20)."));
}

/**
 * Checks `json` with `checkTemplate` (422), compares `hash` with the file on disk (409; an
 * absent `hash` means a new file, 409 when it exists), writes 2-space JSON with section
 * 4.5's key order and a final newline, then rebuilds that project's module with
 * `buildTemplates`. Returns the new file's hash.
 */
export function writeTemplate(
  _ctx: StoreContext,
  _project: string,
  _id: string,
  _json: unknown,
  _hash: string | undefined,
): Promise<{ hash: string }> {
  return Promise.reject(new Error("writeTemplate is not implemented yet (T20)."));
}

/**
 * Deletes the file when `hash` matches (409 otherwise) and rebuilds the project's module.
 * Whether a consumer uses it (F11.7) is the route's check, from the last scan.
 */
export function deleteTemplate(
  _ctx: StoreContext,
  _project: string,
  _id: string,
  _hash: string,
): Promise<void> {
  return Promise.reject(new Error("deleteTemplate is not implemented yet (T20)."));
}

/**
 * The files under `templates/` and `src/templates/` that differ from `HEAD`: modified,
 * added, deleted or untracked, relative to the root, sorted. `GET /api/ship` and the
 * "changed" badge (F10.2) both read it.
 */
export function changedFiles(_ctx: StoreContext): Promise<string[]> {
  return Promise.reject(new Error("changedFiles is not implemented yet (T20)."));
}
