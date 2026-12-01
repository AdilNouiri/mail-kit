import assert from "node:assert/strict";
import { test } from "node:test";
import { renderTemplate } from "mail-kit";
import { templates, welcome } from "mail-kit/templates/example";
import { magicLink } from "mail-kit/templates/majordome";
import { dreamStudio } from "mail-kit/themes/dream-studio";
import { majordome } from "mail-kit/themes/majordome";

test("renders a registry template from the packed package (F9.6 export)", () => {
  assert.ok(templates.includes(welcome));
  const values = Object.fromEntries(welcome.variables.map((v) => [v.name, v.sample]));
  const { subject, html } = renderTemplate(dreamStudio, welcome, values);
  assert.equal(subject, "Welcome, Alex");
  assert.ok(html.includes("Get started"));
});

test("README example: Majordome's magic link through renderTemplate", () => {
  const url = "https://app.example.com/auth/verify?token=EXAMPLE-TOKEN-1234";
  const { subject, html, text } = renderTemplate(majordome, magicLink, { url });
  assert.equal(subject, "Votre lien de connexion Majordome");
  assert.ok(html.includes("Me connecter"));
  assert.ok(html.includes("EXAMPLE-TOKEN-1234"));
  assert.ok(text.includes("EXAMPLE-TOKEN-1234"));
});
