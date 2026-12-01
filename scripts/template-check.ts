import type { Template } from "../src/types.ts";

/** One refusal of a template file (F9.8): the file and the field it names. */
export interface TemplateCheckError {
  /** The file as given to `checkTemplate`, such as `templates/majordome/magic-link.json`. */
  readonly path: string;
  /** Dotted field path inside the file (`blocks.2.url`, `variables.0.name`), or `id`. */
  readonly field: string;
  readonly message: string;
}

export interface TemplateCheckResult {
  /** Set only when `errors` is empty. */
  readonly template?: Template;
  readonly errors: readonly TemplateCheckError[];
}

/**
 * Checks a parsed template file against section 4.5 and F9.8: known fields only, every
 * placeholder declared, every variable used (`when` counts), `id` equal to the file name
 * and `project` to the folder name of `path`, a built-in theme, a constant name that is
 * not reserved. The uniqueness of constant names inside a project is checked by
 * `buildTemplates`, which sees every file. Pure: reads no file.
 */
export function checkTemplate(_json: unknown, _path: string): TemplateCheckResult {
  throw new Error("checkTemplate is not implemented yet (T18).");
}

/**
 * The module constant of a template id: its camel case (`magic-link` → `magicLink`).
 * T20 maps the names a consumer imports back to ids with it.
 */
export function constantName(_id: string): string {
  throw new Error("constantName is not implemented yet (T18).");
}
