import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkTemplate } from "../scripts/template-check.ts";
import { renderTemplate } from "../src/render-template.ts";
import { builtInThemeFor } from "../src/themes/index.ts";
import type { Template, Theme } from "../src/types.ts";
import {
  assertAccessibleMarkup,
  assertDarkModeStatic,
  assertNoForbiddenConstructs,
  assertOutlookFrame,
  assertUnder60KB,
} from "./lint/rules.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

function discover(): { path: string; template: Template }[] {
  const found: { path: string; template: Template }[] = [];
  const base = join(root, "templates");
  for (const project of readdirSync(base, { withFileTypes: true })) {
    if (!project.isDirectory()) continue;
    for (const file of readdirSync(join(base, project.name)).filter((f) => f.endsWith(".json"))) {
      const path = `templates/${project.name}/${file}`;
      const result = checkTemplate(JSON.parse(readFileSync(join(root, path), "utf8")), path);
      expect(result.errors, path).toEqual([]);
      found.push({ path, template: result.template as Template });
    }
  }
  return found;
}

const registry = discover();

describe("F9.7 every template renders", () => {
  it("the registry is not empty", () => {
    expect(registry.length).toBeGreaterThan(0);
  });

  it.each(registry.map((entry) => [entry.path, entry.template] as const))(
    "%s passes the F4 rules with its samples",
    (_, template) => {
      const theme = builtInThemeFor(template.theme, template.lang) as Theme;
      const values = Object.fromEntries(
        template.variables.map((variable) => [variable.name, variable.sample]),
      );
      const { html } = renderTemplate(theme, template, values);
      assertNoForbiddenConstructs(html, theme);
      assertOutlookFrame(html, theme);
      assertDarkModeStatic(html, theme);
      assertUnder60KB(html);
      assertAccessibleMarkup(html, theme);
    },
  );
});
