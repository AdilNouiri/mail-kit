import { describe, expect, it } from "vitest";
import { escapeHtml } from "../src/escape.ts";
import { renderMail } from "../src/render-mail.ts";
import { renderTemplate } from "../src/render-template.ts";
import { defineTheme } from "../src/theme.ts";
import { dreamStudio } from "../src/themes/dream-studio.ts";
import { majordome, majordomeInput } from "../src/themes/majordome.ts";
import { ContentError, type Template } from "../src/types.ts";

const url = "https://app.example.com/l/EXAMPLE-TOKEN-1234";

const magicLink: Template = {
  id: "magic-link",
  project: "majordome",
  name: "Magic link",
  theme: "majordome",
  lang: "fr",
  variables: [
    { name: "url", sample: url },
    { name: "name", sample: "Alex" },
    { name: "deposit", sample: "" },
  ],
  subject: "Votre lien de connexion Majordome",
  preheader: "Valable 15 minutes, une seule fois.",
  blocks: [
    { type: "heading", text: "Votre lien de connexion" },
    { type: "paragraph", content: "Bonjour {{name}}, touchez le bouton pour ouvrir votre espace." },
    { type: "button", label: "Me connecter", url: "{{url}}" },
    { type: "note", content: "Acompte : {{deposit}}", when: "deposit" },
  ],
};

const values = { url, name: "Alex", deposit: "" };

function failure(run: () => unknown): ContentError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ContentError);
    return error as ContentError;
  }
  throw new Error("expected a ContentError");
}

describe("F9.1 placeholders filled", () => {
  it("returns the same mail as renderMail on the filled content", () => {
    const expected = renderMail(majordome, {
      subject: "Votre lien de connexion Majordome",
      preheader: "Valable 15 minutes, une seule fois.",
      blocks: [
        { type: "heading", text: "Votre lien de connexion" },
        {
          type: "paragraph",
          content: "Bonjour Alex, touchez le bouton pour ouvrir votre espace.",
        },
        { type: "button", label: "Me connecter", url },
      ],
    });
    expect(renderTemplate(majordome, magicLink, values)).toEqual(expected);
  });

  it("fills the subject, the preheader and the footer reason", () => {
    const template: Template = {
      ...magicLink,
      subject: "Bonjour {{name}}",
      preheader: "Pour {{name}}",
      footerReason: "Envoyé à {{name}}",
      blocks: [{ type: "button", label: "Ouvrir", url: "{{url}}" }],
    };
    const mail = renderTemplate(majordome, template, values);
    expect(mail.subject).toBe("Bonjour Alex");
    expect(mail.html).toContain("Pour Alex");
    expect(mail.html).toContain("Envoyé à Alex");
  });
});

describe("F9.2 values are escaped, never parsed", () => {
  it("shows the text escaped and does not replace {{other}}", () => {
    const tricky = "<b>{{other}}</b>";
    const { html } = renderTemplate(majordome, magicLink, { ...values, name: tricky });
    expect(html).toContain(escapeHtml(tricky));
    expect(html).not.toContain("<b>{{other}}</b>");
  });

  it("does not replace a placeholder a value introduces for another variable", () => {
    const { html } = renderTemplate(majordome, magicLink, { ...values, name: "{{url}}" });
    expect(html).toContain("Bonjour {{url}}");
  });
});

describe("F9.3 missing or unknown value refused", () => {
  it("names a missing value", () => {
    const error = failure(() =>
      renderTemplate(majordome, magicLink, { name: "Alex", deposit: "" }),
    );
    expect(error.field).toBe("values.url");
  });

  it("names an unknown value", () => {
    const error = failure(() => renderTemplate(majordome, magicLink, { ...values, extra: "x" }));
    expect(error.field).toBe("values.extra");
  });

  it("does not take a name from the prototype as a value", () => {
    const template: Template = {
      ...magicLink,
      variables: [...magicLink.variables, { name: "constructor", sample: "x" }],
      subject: "{{constructor}}",
    };
    expect(failure(() => renderTemplate(majordome, template, values)).field).toBe(
      "values.constructor",
    );
    expect(renderTemplate(majordome, template, { ...values, constructor: "ok" }).subject).toBe(
      "ok",
    );
  });
});

describe("F9.4 conditional block", () => {
  it("leaves the block out when the value is empty", () => {
    expect(renderTemplate(majordome, magicLink, values).html).not.toContain("Acompte");
  });

  it("renders the block when the value is not empty", () => {
    const { html } = renderTemplate(majordome, magicLink, { ...values, deposit: "30 EUR" });
    expect(html).toContain("Acompte : 30 EUR");
  });
});

describe("F9.5 theme must match", () => {
  it("refuses another theme with field theme", () => {
    expect(failure(() => renderTemplate(dreamStudio, magicLink, values)).field).toBe("theme");
  });

  it("accepts a theme made from the majordome input with another footer", () => {
    const custom = defineTheme({
      ...majordomeInput,
      footer: { ...majordomeInput.footer, reason: "Un autre pied de page." },
    });
    expect(renderTemplate(custom, magicLink, values).html).toContain("Un autre pied de page.");
  });
});
