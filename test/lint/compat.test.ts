import { describe, expect, it } from "vitest";
import { fallbackStack } from "../../src/html/css.ts";
import { renderHtml } from "../../src/html/index.ts";
import { renderMail } from "../../src/render-mail.ts";
import { samples } from "../../src/samples.ts";
import { builtInThemes as themes } from "../../src/themes/index.ts";
import { type Block, ContentError, type MailContent, type Theme } from "../../src/types.ts";
import { notice } from "../html/fixtures.ts";
import {
  assertAccessibleMarkup,
  assertDarkModeStatic,
  assertNoForbiddenConstructs,
  assertOutlookFrame,
  assertUnder60KB,
} from "./rules.ts";

const blockSets: Record<string, (theme: Theme) => MailContent> = {
  ...Object.fromEntries(
    Object.entries(samples).map(([name, sample]) => [name, (theme: Theme) => sample(theme.lang)]),
  ),
  "notice fixture (link block, inline link)": () => notice,
};

const cases = Object.entries(themes).flatMap(([themeName, theme]) =>
  Object.entries(blockSets).map(
    ([setName, build]) =>
      [`${themeName} × ${setName}`, theme, build(theme)] as [string, Theme, MailContent],
  ),
);

describe("F4.1 forbidden constructs absent", () => {
  it.each(cases)("%s", (_, theme, content) => {
    assertNoForbiddenConstructs(renderHtml(theme, content), theme);
  });
});

describe("F4.2 Outlook frame", () => {
  it.each(cases)("%s", (_, theme, content) => {
    assertOutlookFrame(renderHtml(theme, content), theme);
  });

  it("replaces Majordome-like web fonts with the fallback stacks", () => {
    const html = renderHtml(themes.majordome, samples["magic-link"]("fr"));
    expect(html).toContain(
      ".mk-heading, .mk-wordmark { font-family:Georgia, 'Times New Roman', serif !important; }",
    );
    expect(html).toContain(
      "font-family:-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif !important;",
    );
    expect(html).toContain(
      "@font-face{font-family:'Gloock';src:url('https://majordomeapp.fr/fonts/Gloock-Regular.woff2') format('woff2');font-weight:400}",
    );
  });
});

describe("F4.2 fallback stack never empty", () => {
  it("keeps the generic family when the stack holds web fonts only", () => {
    expect(fallbackStack(themes.majordome, "'Gloock'")).toBe("'Gloock'");
    expect(fallbackStack(themes.majordome, "'Figtree', sans-serif")).toBe("sans-serif");
    expect(fallbackStack(themes.majordome, "")).toBe("sans-serif");
  });
});

describe("F4.3 dark mode (static part)", () => {
  it.each(cases)("%s: metas and Outlook.com [data-ogsc] text colours", (_, theme, content) => {
    assertDarkModeStatic(renderHtml(theme, content), theme);
  });
});

describe("F4.5 size under Gmail's clip", () => {
  it.each(cases)("%s is under 60 KB", (_, theme, content) => {
    assertUnder60KB(renderHtml(theme, content));
  });

  it("a 30-block mail with long texts stays under 60 KB", () => {
    const long = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ".repeat(5);
    const kinds: Block[] = [
      { type: "paragraph", content: long },
      {
        type: "button",
        label: "Open the page",
        url: "https://app.example.com/a?token=EXAMPLE-TOKEN-1234",
      },
      { type: "note", content: long },
    ];
    const blocks = Array.from({ length: 30 }, (_, index) => kinds[index % kinds.length] as Block);
    const html = renderHtml(themes.majordome, { subject: "Big", preheader: "p", blocks });
    expect(new TextEncoder().encode(html).length).toBeLessThan(60 * 1024);
  });
});

describe("F4.8 oversized mail refused", () => {
  it("F4.8 refuses 30 buttons with 2,000-character URLs", () => {
    const blocks: Block[] = Array.from({ length: 30 }, () => ({
      type: "button",
      label: "Open",
      url: `https://app.example.com/${"a".repeat(2000)}`,
    }));
    for (const theme of Object.values(themes)) {
      try {
        renderMail(theme, { subject: "Big", blocks });
        expect.unreachable("renderMail should refuse an oversized mail");
      } catch (error) {
        expect(error).toBeInstanceOf(ContentError);
        expect((error as ContentError).field).toBe("html");
        expect((error as ContentError).message).toMatch(/\d{6} bytes/);
      }
    }
  });

  it.each(cases)("F4.8 accepts %s, under 60 KB", (_, theme, content) => {
    const { html } = renderMail(theme, content);
    expect(new TextEncoder().encode(html).length).toBeLessThan(60 * 1024);
  });
});

describe("F4.6 accessible (markup)", () => {
  it.each(cases)("%s", (_, theme, content) => {
    assertAccessibleMarkup(renderHtml(theme, content), theme);
  });
});
