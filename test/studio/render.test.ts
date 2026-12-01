import { afterEach, describe, expect, it, vi } from "vitest";
import { majordome } from "../../src/themes/index.ts";
import type { Template } from "../../src/types.ts";
import {
  contrastPairs,
  readRenderBody,
  renderForViewer,
  routes,
  viewerDocuments,
} from "../../studio/routes/render.ts";
import type { StudioContext, StudioRequest } from "../../studio/types.ts";

// Until T18 lands, `renderTemplate` is a stub: this fallback (section 4.5's steps on
// `renderMail`) runs only while the real one throws "not implemented yet".
vi.mock("../../src/render-template.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/render-template.ts")>();
  const { renderMail } = await import("../../src/render-mail.ts");
  const fill = (value: unknown, values: Readonly<Record<string, string>>): unknown => {
    if (typeof value === "string") {
      return value.replace(/\{\{([a-zA-Z][a-zA-Z0-9]{0,39})\}\}/g, (match, name: string) =>
        Object.hasOwn(values, name) ? (values[name] as string) : match,
      );
    }
    if (Array.isArray(value)) return value.map((item) => fill(item, values));
    if (typeof value === "object" && value !== null) {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, values)]));
    }
    return value;
  };
  return {
    renderTemplate: (
      theme: Parameters<typeof actual.renderTemplate>[0],
      template: Template,
      values: Readonly<Record<string, string>>,
    ) => {
      try {
        return actual.renderTemplate(theme, template, values);
      } catch (error) {
        if (!(error instanceof Error) || !/not implemented yet/.test(error.message)) throw error;
        const blocks = template.blocks
          .filter((block) => !(block.when !== undefined && values[block.when] === ""))
          .map(({ when: _when, ...block }) => fill(block, values));
        const { variables: _v, blocks: _b, id: _i, project: _p, name: _n, ...rest } = template;
        const { theme: _t, lang: _l, description: _d, ...content } = rest;
        return renderMail(theme, { ...(fill(content, values) as object), blocks } as never);
      }
    },
  };
});

const url = "https://app.example.com/auth/verify?token=EXAMPLE-TOKEN-1234";

function template(overrides: Partial<Template> = {}): Template {
  return {
    id: "magic-link",
    project: "demo",
    name: "Lien de connexion",
    theme: "majordome",
    lang: "fr",
    variables: [
      { name: "url", sample: url },
      { name: "deposit", sample: "" },
    ],
    subject: "Votre lien de connexion",
    blocks: [
      { type: "heading", text: "Votre lien" },
      { type: "note", content: "Acompte", when: "deposit" },
      { type: "button", label: "Me connecter", url: "{{url}}" },
    ],
    ...overrides,
  };
}

async function loadApp(): Promise<{
  debounce: (fn: () => void, wait: number) => (() => void) & { cancel: () => void };
  RENDER_DELAY: number;
  variableUsage: (template: unknown) => {
    usage: Map<string, { message: boolean; blocks: number }>;
    undeclared: string[];
    unused: string[];
  };
}> {
  // app.js is a browser module outside tsc; a computed path keeps tsc from resolving it.
  const path = "../../studio/public/app.js";
  return import(/* @vite-ignore */ path);
}

describe("POST /api/render (F11.1, F11.2)", () => {
  it("F11.1: renders with the samples and returns the viewer's light and dark documents", () => {
    const answer = renderForViewer(template(), { url, deposit: "" });
    expect(answer.errors).toEqual([]);
    expect(answer.subject).toBe("Votre lien de connexion");
    expect(answer.html).toContain(url.replace(/&/g, "&amp;"));
    expect(answer.html).not.toContain("Acompte");
    expect(answer.text).toContain("Me connecter");
    expect(answer.bytes).toBe(new TextEncoder().encode(answer.html).length);
    expect(answer.viewer?.dark).toContain("@media all {");
    expect(answer.viewer?.dark).not.toContain("prefers-color-scheme");
    expect(answer.viewer?.light).toContain("@media not all {");
    expect(answer.viewer?.light).toContain('<meta name="color-scheme" content="light">');
    expect(answer.html).toContain("@media (prefers-color-scheme: dark)");
  });

  it("F11.2: lists the theme's contrast pairs with their ratios, the main three first", () => {
    const pairs = contrastPairs(majordome);
    expect(pairs.slice(0, 3)).toEqual([
      { pair: "text on card", ratio: 16.23 },
      { pair: "button", ratio: 5.2 },
      { pair: "muted", ratio: 5.36 },
    ]);
    expect(pairs.length).toBeGreaterThan(3);
    expect(renderForViewer(template(), { url, deposit: "" }).contrast).toEqual(pairs);
  });

  it("F11.2: a content error is in `errors` with the template's block index, never a 4xx", () => {
    const answer = renderForViewer(template(), { url: "javascript:alert(1)", deposit: "" });
    expect(answer.html).toBe("");
    expect(answer.viewer).toBeNull();
    // The note at index 1 is dropped (`when` empty): renderMail sees the button at 1.
    expect(answer.errors).toEqual([
      expect.objectContaining({ blockIndex: 2, field: "url", message: expect.any(String) }),
    ]);
    const kept = renderForViewer(template(), { url: "javascript:alert(1)", deposit: "50 €" });
    expect(kept.errors[0]?.blockIndex).toBe(2);
  });

  it("F11.2: a subject error has no block index", () => {
    const answer = renderForViewer(template({ subject: "two\nlines" }), { url, deposit: "" });
    expect(answer.errors).toEqual([expect.objectContaining({ field: "subject" })]);
    expect(answer.errors[0]).not.toHaveProperty("blockIndex");
  });

  it("an unknown theme is an error, not a crash", () => {
    const answer = renderForViewer(template({ theme: "other" as never }), { url, deposit: "" });
    expect(answer.errors).toEqual([expect.objectContaining({ field: "theme" })]);
    expect(answer.contrast).toEqual([]);
  });

  it("values default to the variables' samples", () => {
    const { values } = readRenderBody({ template: template() });
    expect({ ...values }).toEqual({ url, deposit: "" });
    expect(readRenderBody({ template: template(), values: { url: "x" } }).values).toEqual({
      url: "x",
    });
  });

  it("a body that is not a template is a 400", async () => {
    const route = routes.find((candidate) => candidate.path === "/api/render");
    const call = (body: unknown) =>
      route?.handle({ json: async () => body } as unknown as StudioRequest, {} as StudioContext);
    for (const body of [
      null,
      {},
      { template: { blocks: "x" } },
      { template: { blocks: [1] } },
      { template: { blocks: [], variables: [{ name: "a" }] } },
      { template: { blocks: [] }, values: { a: 1 } },
    ]) {
      await expect(call(body)).rejects.toMatchObject({ status: 400, code: "invalid_body" });
    }
    await expect(call({ template: template() })).resolves.toMatchObject({ status: 200 });
  });

  it("only the dark-mode query and the scheme meta change in the viewer documents", () => {
    const html = `<meta name="color-scheme" content="light dark"><style>@media (prefers-color-scheme: dark) { a{} }</style>`;
    expect(viewerDocuments(html)).toEqual({
      light: `<meta name="color-scheme" content="light"><style>@media not all { a{} }</style>`,
      dark: `<meta name="color-scheme" content="dark"><style>@media all { a{} }</style>`,
    });
  });
});

describe("app.js (F11.1, F11.4)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("F11.1: the render waits 250 ms after the last change (fake clock)", async () => {
    vi.useFakeTimers();
    const { debounce, RENDER_DELAY } = await loadApp();
    expect(RENDER_DELAY).toBe(250);
    const render = vi.fn();
    const schedule = debounce(render, RENDER_DELAY);
    schedule();
    vi.advanceTimersByTime(200);
    schedule();
    vi.advanceTimersByTime(249);
    expect(render).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(render).toHaveBeenCalledTimes(1);
    schedule();
    schedule.cancel();
    vi.advanceTimersByTime(1000);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("F11.4: a typed placeholder is undeclared, a declared name nothing uses is unused", async () => {
    const { variableUsage } = await loadApp();
    const found = variableUsage({
      subject: "Hello {{firstName}}",
      variables: [
        { name: "url", sample: url },
        { name: "deposit", sample: "" },
        { name: "spare", sample: "" },
      ],
      blocks: [
        { type: "button", label: "Go", url: "{{url}}" },
        { type: "note", content: ["Paid ", { bold: "{{amount}}" }], when: "deposit" },
        { type: "paragraph", content: [{ text: "here", url: "{{url}}" }] },
        { type: "heading", text: "{{ not a name }} {{1x}}" },
      ],
    });
    expect(found.undeclared.sort()).toEqual(["amount", "firstName"]);
    expect(found.unused).toEqual(["spare"]);
    expect(found.usage.get("url")).toEqual({ message: false, blocks: 2 });
    expect(found.usage.get("deposit")).toEqual({ message: false, blocks: 1 });
    expect(found.usage.get("firstName")).toEqual({ message: true, blocks: 0 });
  });
});
