import type { RenderedMail, Template, Theme } from "./types.ts";

/**
 * Renders a registry template (section 4.5): checks the values (F9.3) and the theme (F9.5),
 * drops the `when` blocks, replaces each `{{name}}` once, then calls `renderMail`.
 * Throws `ContentError` with `field` `values.<name>` or `theme`, and every error of
 * `renderMail`.
 */
export function renderTemplate(
  _theme: Theme,
  _template: Template,
  _values: Readonly<Record<string, string>>,
): RenderedMail {
  throw new Error("renderTemplate is not implemented yet (T18).");
}
