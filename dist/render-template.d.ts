import { type RenderedMail, type Template, type Theme } from "./types.ts";
/**
 * Renders a registry template (section 4.5): checks the values (F9.3) and the theme and its
 * language (F9.5), drops the `when` blocks, replaces each `{{name}}` once, then calls `renderMail`.
 * Throws `ContentError` with `field` `values.<name>` or `theme`, and every error of
 * `renderMail`.
 */
export declare function renderTemplate(theme: Theme, template: Template, values: Readonly<Record<string, string>>): RenderedMail;
