import { describe, expect, it } from "vitest";
import { renderTemplate } from "../src/render-template.ts";
import { templates } from "../src/templates/majordome.ts";
import { dreamStudio } from "../src/themes/dream-studio.ts";
import { builtInThemeFor, builtInThemes } from "../src/themes/index.ts";
import { majordome, majordomeEn } from "../src/themes/majordome.ts";
import { ContentError, type Template } from "../src/types.ts";

const frenchTemplates = templates.filter((t) => t.lang === "fr");
const englishTemplates = templates.filter((t) => t.lang === "en");

function samplesOf(template: Template): Record<string, string> {
  return Object.fromEntries(template.variables.map((v) => [v.name, v.sample]));
}

describe("T29 the English Majordome theme", () => {
  it("keeps the id, colours, fonts and logo, and changes the language and the footer", () => {
    expect(majordomeEn.id).toBe("majordome");
    expect(majordomeEn.lang).toBe("en");
    expect(majordomeEn.colors).toEqual(majordome.colors);
    expect(majordomeEn.dark).toEqual(majordome.dark);
    expect(majordomeEn.fonts).toEqual(majordome.fonts);
    expect(majordomeEn.logo).toEqual(majordome.logo);
    expect(majordomeEn.footer).toEqual({
      reason:
        "You are receiving this email because someone asked to sign in to Majordome with this address.",
      legal: "Majordome · majordomeapp.fr",
      link: { label: "Privacy", url: "https://majordomeapp.fr/en/confidentialite/" },
    });
  });

  it("leaves the French theme as it was", () => {
    expect(majordome.lang).toBe("fr");
    expect(majordome.footer.link?.label).toBe("Confidentialité");
  });
});

describe("T29 builtInThemeFor", () => {
  it("returns the built-in theme of the id and language", () => {
    expect(builtInThemeFor("majordome", "fr")).toBe(majordome);
    expect(builtInThemeFor("majordome", "en")).toBe(majordomeEn);
    expect(builtInThemeFor("dream-studio", "en")).toBe(dreamStudio);
  });

  it("returns undefined when no built-in theme has that language", () => {
    expect(builtInThemeFor("dream-studio", "fr")).toBeUndefined();
  });

  it("leaves builtInThemes with one theme per id", () => {
    expect(Object.keys(builtInThemes)).toEqual(["majordome", "dream-studio"]);
    expect(builtInThemes.majordome).toBe(majordome);
  });
});

describe("T29 renderTemplate checks the language (F9.5)", () => {
  const french = frenchTemplates.find((t) => t.id === "magic-link") as Template;
  const english = englishTemplates.find((t) => t.id === "magic-link-en") as Template;

  it("refuses an English template with the French theme", () => {
    try {
      renderTemplate(majordome, english, samplesOf(english));
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ContentError);
      expect((error as ContentError).field).toBe("theme");
    }
  });

  it("refuses a French template with the English theme", () => {
    expect(() => renderTemplate(majordomeEn, french, samplesOf(french))).toThrow(ContentError);
  });
});

describe("T29 the English Majordome templates", () => {
  it("has one English twin per French template", () => {
    expect(englishTemplates.map((t) => t.id).sort()).toEqual(
      frenchTemplates.map((t) => `${t.id}-en`).sort(),
    );
  });

  const frenchWords = [
    /Bonjour/,
    /Vous recevez/,
    /Confidentialit/,
    /rendez-vous/i,
    /acompte/i,
    /votre/i,
    /\bvous\b/i,
    /annul/i,
  ];

  describe.each(englishTemplates.map((t) => [t.id, t] as const))("%s", (id, template) => {
    const twin = frenchTemplates.find((t) => `${t.id}-en` === id) as Template;

    it("has the variables, order, theme and blocks of its French twin", () => {
      expect(template.theme).toBe(twin.theme);
      expect(template.variables.map((v) => v.name)).toEqual(twin.variables.map((v) => v.name));
      expect(template.blocks.map((b) => [b.type, b.when])).toEqual(
        twin.blocks.map((b) => [b.type, b.when]),
      );
    });

    it("renders with majordomeEn and its samples, in English only", () => {
      const mail = renderTemplate(majordomeEn, template, samplesOf(template));
      expect(mail.html).toContain('lang="en"');
      for (const word of frenchWords) {
        expect(mail.subject).not.toMatch(word);
        expect(mail.html).not.toMatch(word);
        expect(mail.text).not.toMatch(word);
      }
      expect(mail.html).toContain("Privacy");
    });
  });
});

describe("T29 the French templates are unchanged", () => {
  it("still render with the French theme and its footer", () => {
    for (const template of frenchTemplates) {
      const mail = renderTemplate(majordome, template, samplesOf(template));
      expect(mail.html).toContain('lang="fr"');
      expect(mail.html).toContain("Confidentialité");
    }
  });
});
