import assert from "node:assert/strict";
import { test } from "node:test";
import { renderTemplate } from "mail-kit";
import { templates, welcome } from "mail-kit/templates/example";
import { dreamStudio } from "mail-kit/themes/dream-studio";

test("renders a registry template from the packed package (F9.6 export)", () => {
  assert.ok(templates.includes(welcome));
  const values = Object.fromEntries(welcome.variables.map((v) => [v.name, v.sample]));
  const { subject, html } = renderTemplate(dreamStudio, welcome, values);
  assert.equal(subject, "Welcome, Alex");
  assert.ok(html.includes("Get started"));
});
