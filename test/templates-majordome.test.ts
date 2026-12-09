import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderMail } from "../src/render-mail.ts";
import { renderTemplate } from "../src/render-template.ts";
import { templates } from "../src/templates/majordome.ts";
import { defineTheme } from "../src/theme.ts";
import { majordomeInput } from "../src/themes/majordome.ts";
import type { MailContent, Template, ThemeInput } from "../src/types.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const fixtures = join(root, "test/fixtures/majordome");
const registry = join(root, "templates/majordome");

interface Fixture {
  template: string;
  cases: {
    branch: string;
    values: Record<string, string>;
    /** A key of `common.json`'s `themeInputs`; null: the code passes the built-in theme. */
    themeInput: string | null;
    content: MailContent;
  }[];
}

const common = JSON.parse(readFileSync(join(fixtures, "common.json"), "utf8")) as {
  themeInputs: Record<string, ThemeInput>;
};
const files = readdirSync(fixtures).filter((f) => f.endsWith(".json") && f !== "common.json");
const loaded: Fixture[] = files.map((f) => JSON.parse(readFileSync(join(fixtures, f), "utf8")));
const byId = new Map(templates.map((t) => [t.id, t]));

const cases = loaded.flatMap((fixture) =>
  fixture.cases.map((c) => [`${fixture.template}: ${c.branch}`, fixture.template, c] as const),
);

function themeFor(key: string | null) {
  if (key === null) return defineTheme(majordomeInput);
  const input = common.themeInputs[key];
  if (!input) throw new Error(`no theme input ${key}`);
  return defineTheme(input);
}

describe("F9.9 Majordome's mails seeded", () => {
  it("one template per code mail, each with at least one captured branch", () => {
    const ids = readdirSync(registry)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""))
      .filter((id) => !id.endsWith("-en"))
      .sort();
    expect(loaded.map((f) => f.template).sort()).toEqual(ids);
    for (const fixture of loaded) expect(fixture.cases.length).toBeGreaterThan(0);
    expect([...byId.keys()].filter((id) => !id.endsWith("-en")).sort()).toEqual(ids);
  });

  it.each(cases)("%s renders as the code mail", (_, id, c) => {
    const template = byId.get(id) as Template;
    expect(template).toBeDefined();
    const theme = themeFor(c.themeInput);
    expect(renderTemplate(theme, template, c.values)).toEqual(renderMail(theme, c.content));
  });
});
