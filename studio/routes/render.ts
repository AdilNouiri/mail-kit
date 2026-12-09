import { contrastRatio } from "../../src/contrast.ts";
import { renderTemplate } from "../../src/render-template.ts";
import { builtInThemeFor, builtInThemes } from "../../src/themes/index.ts";
import { type BuiltInThemeId, ContentError, type Template, type Theme } from "../../src/types.ts";
import { jsonResponse, type Route, StudioError } from "../types.ts";

export interface ContrastPair {
  readonly pair: string;
  readonly ratio: number;
}

export interface RenderError {
  readonly blockIndex?: number;
  readonly field: string;
  readonly message: string;
}

/** The answer of `POST /api/render` (06-api 6.3), plus the viewer's two documents. */
export interface RenderAnswer {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly bytes: number;
  readonly contrast: readonly ContrastPair[];
  readonly errors: readonly RenderError[];
  /** `html` forced to one colour scheme, for the viewer only; null when nothing rendered. */
  readonly viewer: { readonly light: string; readonly dark: string } | null;
}

/** The first three are the main pairs the checks panel shows; the popover lists them all. */
export function contrastPairs(theme: Theme): ContrastPair[] {
  const c = theme.colors;
  const d = theme.dark;
  const pairs: [string, string, string][] = [
    ["text on card", c.text, c.card],
    ["button", c.onAccent, c.accent],
    ["muted", c.muted, c.card],
    ["soft text on card", c.textSoft, c.card],
    ["link on card", c.link, c.card],
    ["banner", c.onBrand, c.brand],
    ["footer on canvas", c.footerText, c.canvas],
    ["dark: text on card", d.text, d.card],
    ["dark: soft text on card", d.textSoft, d.card],
    ["dark: muted", d.muted, d.card],
    ["dark: link on card", d.link, d.card],
  ];
  return pairs.map(([pair, foreground, background]) => ({
    pair,
    ratio: Math.round(contrastRatio(foreground, background) * 100) / 100,
  }));
}

const DARK_QUERY = "@media (prefers-color-scheme: dark)";
const SCHEME_META = '<meta name="color-scheme" content="light dark">';

/**
 * The viewer cannot set the frame's `prefers-color-scheme`, so the server rewrites the one
 * dark-mode query: always on for "Dark", never on for "Light". Never saved nor sent as mail.
 */
export function viewerDocuments(html: string): { light: string; dark: string } {
  const force = (query: string, scheme: string): string =>
    html
      .replace(DARK_QUERY, query)
      .replace(SCHEME_META, `<meta name="color-scheme" content="${scheme}">`);
  return { light: force("@media not all", "light"), dark: force("@media all", "dark") };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalid(message: string, field: string): StudioError {
  return new StudioError(400, "invalid_body", message, { field });
}

/** The shape renderTemplate can walk; the content rules themselves answer as `errors`. */
export function readRenderBody(body: unknown): {
  template: Template;
  values: Record<string, string>;
} {
  if (!isRecord(body) || !isRecord(body.template)) {
    throw invalid("The body must be { template, values? }.", "template");
  }
  const template = body.template;
  if (!Array.isArray(template.blocks) || !template.blocks.every(isRecord)) {
    throw invalid("blocks must be a list of objects.", "template.blocks");
  }
  const variables = template.variables ?? [];
  if (
    !Array.isArray(variables) ||
    !variables.every(
      (variable) =>
        isRecord(variable) &&
        typeof variable.name === "string" &&
        typeof variable.sample === "string",
    )
  ) {
    throw invalid("variables must be a list of { name, sample }.", "template.variables");
  }
  let values: Record<string, string>;
  if (body.values === undefined) {
    values = Object.create(null) as Record<string, string>;
    for (const variable of variables as { name: string; sample: string }[]) {
      values[variable.name] = variable.sample;
    }
  } else if (
    isRecord(body.values) &&
    Object.values(body.values).every((value) => typeof value === "string")
  ) {
    values = body.values as Record<string, string>;
  } else {
    throw invalid("values must map names to strings.", "values");
  }
  if (typeof template.subject !== "string") {
    throw invalid("subject must be a string.", "template.subject");
  }
  for (const field of ["preheader", "footerReason"]) {
    if (template[field] !== undefined && typeof template[field] !== "string") {
      throw invalid(`${field} must be a string when given.`, `template.${field}`);
    }
  }
  return { template: { ...template, variables } as unknown as Template, values };
}

/**
 * `renderTemplate` drops the `when` blocks before `renderMail`, whose `blockIndex` counts
 * the blocks left; the editor needs the index in the template.
 */
function templateBlockIndex(
  template: Template,
  values: Readonly<Record<string, string>>,
  renderedIndex: number,
): number {
  const kept: number[] = [];
  template.blocks.forEach((block, index) => {
    const when = block.when;
    const dropped = typeof when === "string" && Object.hasOwn(values, when) && values[when] === "";
    if (!dropped) kept.push(index);
  });
  return kept[renderedIndex] ?? renderedIndex;
}

export function renderForViewer(
  template: Template,
  values: Readonly<Record<string, string>>,
): RenderAnswer {
  const empty = { subject: "", html: "", text: "", bytes: 0, viewer: null };
  const themeId: unknown = template.theme;
  const theme =
    typeof themeId === "string" && Object.hasOwn(builtInThemes, themeId)
      ? (builtInThemeFor(themeId as BuiltInThemeId, template.lang) ??
        builtInThemes[themeId as BuiltInThemeId])
      : undefined;
  if (theme === undefined) {
    return {
      ...empty,
      contrast: [],
      errors: [{ field: "theme", message: "theme must be a built-in theme id." }],
    };
  }
  const contrast = contrastPairs(theme);
  try {
    const mail = renderTemplate(theme, template, values);
    return {
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      bytes: new TextEncoder().encode(mail.html).length,
      contrast,
      errors: [],
      viewer: viewerDocuments(mail.html),
    };
  } catch (error) {
    if (!(error instanceof ContentError)) throw error;
    const found: RenderError =
      error.blockIndex === undefined
        ? { field: error.field, message: error.message }
        : {
            blockIndex: templateBlockIndex(template, values, error.blockIndex),
            field: error.field,
            message: error.message,
          };
    return { ...empty, contrast, errors: [found] };
  }
}

export const routes: Route[] = [
  {
    method: "POST",
    path: "/api/render",
    handle: async (request) => {
      const { template, values } = readRenderBody(await request.json());
      return jsonResponse(200, renderForViewer(template, values));
    },
  },
];
