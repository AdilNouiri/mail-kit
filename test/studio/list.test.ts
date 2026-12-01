import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { TemplatesData } from "../../studio/types.ts";
import { renderList } from "../../studio/views/list.ts";
import { send, startTestStudio, type TestStudio } from "./helpers.ts";

// templatesData is replaced by a stub that serves fixed data for the page; server.test.ts
// reads GET / over the real registry.
const templatesData = vi.hoisted(() => vi.fn());
vi.mock("../../studio/routes/templates.ts", () => ({ routes: [], templatesData }));

const sampleData: TemplatesData = {
  projects: [
    {
      id: "majordome",
      templates: [
        {
          id: "magic-link",
          name: "Lien de connexion",
          theme: "majordome",
          lang: "fr",
          variables: 1,
          changed: false,
          usedBy: ["majordome-app"],
        },
        {
          id: "booking-moved",
          name: "Réservation déplacée",
          theme: "majordome",
          lang: "fr",
          variables: 6,
          changed: true,
          usedBy: [],
        },
      ],
    },
    {
      id: "example",
      templates: [
        {
          id: "welcome",
          name: "Welcome <b>",
          theme: "dream-studio",
          lang: "en",
          variables: 2,
          changed: false,
          usedBy: [],
        },
      ],
    },
  ],
  codeMails: [
    {
      repository: "majordome-app",
      file: "app/src/mail.tsx",
      line: 12,
      subject: "Votre lien de connexion Majordome",
    },
    { repository: "majordome-app", file: "app/src/notify.ts", line: 31, subject: null },
  ],
  otherSenders: [
    {
      name: "dream-studio",
      path: "/example/projects/ventures/dream-studio",
      dependencies: ["resend"],
    },
  ],
  roots: [
    { path: "/example/projects", found: true },
    { path: "/example/missing", found: false },
  ],
  warnings: [],
  scannedAt: "2026-12-01T09:30:00.000Z",
};

function section(html: string, project: string): string {
  const start = html.indexOf(`data-project="${project}"`);
  expect(start).toBeGreaterThan(-1);
  return html.slice(start, html.indexOf("</section>\n</section>", start));
}

describe("F10.2 every template listed", () => {
  it("shows one row per template grouped by project, with name, id, theme, variables and changed", () => {
    const html = renderList(sampleData);
    const majordome = section(html, "majordome");
    expect(majordome).toContain("Lien de connexion");
    expect(majordome).toContain("magic-link · 1 variable<");
    expect(majordome).toContain("booking-moved · 6 variables");
    expect(majordome).toContain('href="/t/majordome/magic-link"');
    expect(majordome.match(/>changed</g)).toHaveLength(1);
    expect(majordome.indexOf("changed")).toBeGreaterThan(majordome.indexOf("Lien de connexion"));
    expect(majordome).toContain(">fr<");
    expect(html).toContain("3 templates · 2 projects · scanned 01 Dec 2026, 09:30 UTC");
  });

  it("escapes names", () => {
    const html = renderList(sampleData);
    expect(html).toContain("Welcome &lt;b&gt;");
    expect(html).not.toContain("Welcome <b>");
  });

  it("escapes every field read from repositories or templates", () => {
    const evil = "<i>x</i>";
    const html = renderList({
      projects: [
        {
          id: evil,
          templates: [
            {
              id: evil,
              name: "n",
              theme: evil as never,
              lang: evil as never,
              variables: 1,
              changed: false,
              usedBy: [evil],
            },
          ],
        },
      ],
      codeMails: [{ repository: evil, file: evil, line: 1, subject: evil }],
      otherSenders: [{ name: evil, path: evil, dependencies: [evil as never] }],
      roots: [{ path: evil, found: false }],
      warnings: [{ name: evil, path: "p", message: evil }],
      scannedAt: null,
    });
    expect(html).not.toContain(evil);
    expect(html).toContain("&lt;i&gt;x&lt;/i&gt;");
  });

  it("does not show adoption pending on a project with no template", () => {
    const html = renderList({ ...sampleData, projects: [{ id: "empty", templates: [] }] });
    expect(html).toContain('data-project="empty"');
    expect(html).not.toContain("adoption pending");
  });

  it("answers with an empty state and a null scan time", () => {
    const html = renderList({ ...sampleData, projects: [], scannedAt: null });
    expect(html).toContain("No templates yet");
    expect(html).toContain("not scanned yet");
  });
});

describe("F10.3 usage per project", () => {
  it("shows used by, not used yet, and adoption pending on a project with no use", () => {
    const html = renderList(sampleData);
    const majordome = section(html, "majordome");
    expect(majordome).toContain("used by majordome-app");
    expect(majordome).toContain("not used yet");
    expect(majordome).not.toContain("adoption pending");
    const example = section(html, "example");
    expect(example).toContain("not used yet");
    expect(example).toContain("adoption pending");
  });

  it("T27: a project no consumer uses shows no consumer found; the consumer tag stays dropped", () => {
    const html = renderList(sampleData);
    expect(section(html, "example")).toContain("1 template · no consumer found");
    expect(section(html, "majordome")).not.toContain("no consumer found");
    expect(html).not.toContain("mail-kit 0.1");
    const withCodeOnly = renderList({
      ...sampleData,
      projects: [
        {
          id: "majordome-app",
          templates: [
            {
              id: "welcome",
              name: "Welcome",
              theme: "dream-studio",
              lang: "en",
              variables: 0,
              changed: false,
              usedBy: [],
            },
          ],
        },
      ],
    });
    expect(section(withCodeOnly, "majordome-app")).toContain("adoption pending");
    expect(section(withCodeOnly, "majordome-app")).not.toContain("no consumer found");
  });
});

describe("F10.5 code mails shown", () => {
  it("shows an In code card per project, file and line, subject, marked not editable here", () => {
    const html = renderList(sampleData);
    const start = html.indexOf('data-code-project="majordome-app"');
    expect(start).toBeGreaterThan(-1);
    const card = html.slice(start, html.indexOf("Sends mail without", start));
    expect(card).toContain("In code · majordome-app");
    expect(card).toContain("app/src/mail.tsx:12");
    expect(card).toContain("Votre lien de connexion Majordome");
    expect(card).toContain("app/src/notify.ts:31");
    expect(card).toContain("subject built at run time");
    expect(card).toContain("not editable here");
    expect(card).toContain("2 renderMail calls");
  });
});

describe("F10.6 senders without mail-kit", () => {
  it("lists the repository with its dependency named, and omits the card when none", () => {
    const html = renderList(sampleData);
    const start = html.indexOf("Sends mail without mail-kit");
    expect(start).toBeGreaterThan(-1);
    expect(html.slice(start)).toContain("dream-studio");
    expect(html.slice(start)).toContain(">resend<");
    expect(html.slice(start)).toContain(">ventures/dream-studio<");
    expect(html).not.toContain("/example/projects/ventures");
    const outside = renderList({
      ...sampleData,
      otherSenders: [{ name: "legacy", path: "/elsewhere/legacy", dependencies: ["nodemailer"] }],
    });
    expect(outside).toContain(">legacy</p>");
    expect(outside).not.toContain("/elsewhere/legacy");
    expect(renderList({ ...sampleData, otherSenders: [] })).not.toContain(
      "Sends mail without mail-kit",
    );
  });
});

describe("F10 edge cases: roots and warnings", () => {
  it("shows a root not found as a muted line and warnings", () => {
    const html = renderList({
      ...sampleData,
      warnings: [{ name: "broken", path: "/example/broken", message: "git failed" }],
    });
    expect(html).toContain("root not found: /example/missing");
    expect(html).not.toContain("root not found: /example/projects");
    expect(html).toContain("broken: git failed");
  });

  it("has the Rescan form and loads /list.js", () => {
    const html = renderList(sampleData);
    expect(html).toContain('id="rescan-form"');
    expect(html).toContain('aria-label="Rescan"');
    expect(html).toContain('<script type="module" src="/list.js"></script>');
    expect(html).not.toContain("style=");
  });
});

describe("GET / over the studio", () => {
  let studio: TestStudio;
  beforeAll(async () => {
    studio = await startTestStudio();
  });
  afterAll(async () => {
    await studio.close();
  });
  beforeEach(() => {
    templatesData.mockReset();
  });

  it("serves the list from templatesData with the context", async () => {
    templatesData.mockResolvedValue(sampleData);
    const response = await send(studio.port, { path: "/" });
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.body).toContain("Lien de connexion");
    expect(templatesData).toHaveBeenCalledWith(studio.studio.ctx);
  });

  it("answers 500 internal when the data cannot be built", async () => {
    templatesData.mockRejectedValue(new Error("boom"));
    const response = await send(studio.port, { path: "/" });
    expect(response.status).toBe(500);
    expect(response.body).toContain("internal");
    expect(response.body).not.toContain("boom");
  });

  it("serves /list.js", async () => {
    const response = await send(studio.port, { path: "/list.js" });
    expect(response.status).toBe(200);
    expect(response.body).toContain("/api/scan");
  });
});
