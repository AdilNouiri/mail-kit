import { renderMail } from "./render-mail.ts";
import {
  type Block,
  ContentError,
  type MailContent,
  type RenderedMail,
  type Template,
  type Theme,
} from "./types.ts";

const PLACEHOLDER = /\{\{([a-zA-Z][a-zA-Z0-9]{0,39})\}\}/g;

function fill(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(PLACEHOLDER, (match, name: string) =>
    Object.hasOwn(values, name) ? (values[name] as string) : match,
  );
}

function fillDeep(value: unknown, values: Readonly<Record<string, string>>): unknown {
  if (typeof value === "string") return fill(value, values);
  if (Array.isArray(value)) return value.map((item) => fillDeep(item, values));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, fillDeep(item, values)]),
    );
  }
  return value;
}

/**
 * Renders a registry template (section 4.5): checks the values (F9.3) and the theme and its
 * language (F9.5), drops the `when` blocks, replaces each `{{name}}` once, then calls `renderMail`.
 * Throws `ContentError` with `field` `values.<name>` or `theme`, and every error of
 * `renderMail`.
 */
export function renderTemplate(
  theme: Theme,
  template: Template,
  values: Readonly<Record<string, string>>,
): RenderedMail {
  if (theme.id !== template.theme) {
    throw new ContentError(
      "theme",
      `The template "${template.id}" is written for the theme "${template.theme}", not "${theme.id}".`,
    );
  }
  if (theme.lang !== template.lang) {
    throw new ContentError(
      "theme",
      `The template "${template.id}" is in "${template.lang}", but the theme "${theme.id}" is in "${theme.lang}".`,
    );
  }
  const declared = new Set(template.variables.map((variable) => variable.name));
  for (const name of declared) {
    if (!Object.hasOwn(values, name) || typeof values[name] !== "string") {
      throw new ContentError(`values.${name}`, `The value "${name}" is missing or not a string.`);
    }
  }
  for (const name of Object.keys(values)) {
    if (!declared.has(name)) {
      throw new ContentError(
        `values.${name}`,
        `The template "${template.id}" declares no variable "${name}".`,
      );
    }
  }

  const blocks = template.blocks
    .filter((block) => block.when === undefined || values[block.when] !== "")
    .map((block) => {
      const { when: _when, ...rest } = block;
      return fillDeep(rest, values) as Block;
    });

  const content: MailContent = {
    subject: fill(template.subject, values),
    ...(template.preheader === undefined ? {} : { preheader: fill(template.preheader, values) }),
    blocks,
    ...(template.footerReason === undefined
      ? {}
      : { footerReason: fill(template.footerReason, values) }),
  };
  return renderMail(theme, content);
}
