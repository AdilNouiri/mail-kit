import { expect } from "vitest";
import type { Theme } from "../../src/types.ts";

/** F4.1: no forbidden construct, no class without an inline style, only the theme's font urls. */
export function assertNoForbiddenConstructs(html: string, theme: Theme): void {
  for (const forbidden of [/<script/i, /<link/i, /<svg/i, /<img[^>]*src="[^"]*\.svg/i, /<form/i]) {
    expect(html).not.toMatch(forbidden);
  }
  for (const forbidden of [/display:\s*flex/i, /display:\s*grid/i, /position:/i, /var\(/i]) {
    expect(html).not.toMatch(forbidden);
  }
  const fontUrls = new Set(theme.webFonts.map((font) => font.url));
  for (const match of html.matchAll(/url\(\s*['"]?([^'")]*)['"]?\s*\)/gi)) {
    expect(fontUrls.has(match[1] ?? ""), `url(${match[1]})`).toBe(true);
  }
  for (const tag of html.matchAll(/<[a-z][^>]*\sclass="[^"]*"[^>]*>/gi)) {
    expect(tag[0], "a class needs an inline style for the light look").toMatch(/\sstyle="[^"]+"/);
  }
}

/** F4.2: the Outlook frame, with web fonts replaced by fallback stacks. */
export function assertOutlookFrame(html: string, theme: Theme): void {
  expect(html).toContain('xmlns:v="urn:schemas-microsoft-com:vml"');
  expect(html).toContain('xmlns:o="urn:schemas-microsoft-com:office:office"');
  expect(html).toContain(
    "<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->",
  );
  expect(html).toContain(
    '<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->',
  );
  const mso = /<!--\[if mso\]><style>([\s\S]*?)<\/style><!\[endif\]-->/.exec(html)?.[1];
  expect(mso).toBeDefined();
  for (const font of theme.webFonts) expect(mso).not.toContain(font.family);
}

/** F4.3: the static part of dark mode. */
export function assertDarkModeStatic(html: string, theme: Theme): void {
  expect(html).toContain('<meta name="color-scheme" content="light dark">');
  expect(html).toContain('<meta name="supported-color-schemes" content="light dark">');
  const d = theme.dark;
  expect(html).toContain(`[data-ogsc] .mk-heading { color:${d.text} !important; }`);
  expect(html).toContain(`[data-ogsc] .mk-text { color:${d.textSoft} !important; }`);
  expect(html).toContain(
    `[data-ogsc] .mk-code, [data-ogsc] .mk-note { color:${d.text} !important; }`,
  );
  expect(html).toContain(
    `[data-ogsc] .mk-small, [data-ogsc] .mk-footer { color:${d.muted} !important; }`,
  );
  expect(html).toContain(
    `[data-ogsc] .mk-small a, [data-ogsc] .mk-link { color:${d.link} !important; }`,
  );
}

/** F4.5: under Gmail's clip. */
export function assertUnder60KB(html: string): void {
  expect(new TextEncoder().encode(html).length).toBeLessThan(60 * 1024);
}

/** F4.6: accessible markup. */
export function assertAccessibleMarkup(html: string, theme: Theme): void {
  expect(html).toContain(`<html lang="${theme.lang}" `);
  for (const table of html.matchAll(/<table\b[^>]*>/g)) {
    expect(table[0]).toContain('role="presentation"');
  }
  for (const img of html.matchAll(/<img\b[^>]*>/g)) expect(img[0]).toContain('alt=""');
  expect(html).toMatch(/<h1 class="mk-heading"/);
  expect(html).not.toMatch(/<h[2-6]\b/);
}
