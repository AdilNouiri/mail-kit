import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Browser, BrowserContext, Locator, Page, Route as PageRoute } from "playwright-core";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Template } from "../../src/types.ts";
import { creatorPage } from "../../studio/views/new.ts";
import { launch } from "../lint/browser.ts";
import { startTestStudio, type TestStudio } from "./helpers.ts";

const url = "https://app.example.com/auth/verify?token=EXAMPLE-TOKEN-1234";
const magicLink: Template = {
  id: "magic-link",
  project: "demo",
  name: "Lien de connexion",
  theme: "majordome",
  lang: "fr",
  variables: [{ name: "url", sample: url }],
  subject: "Votre lien de connexion",
  preheader: "Valable 15 minutes.",
  blocks: [
    { type: "heading", text: "Votre lien de connexion" },
    { type: "paragraph", content: "Bonjour, touchez le bouton." },
    { type: "button", label: "Me connecter", url: "{{url}}" },
  ],
};
const shipFiles = ["src/templates/demo.ts", "templates/demo/magic-link.json"];
const notice =
  "Consumers get this change with the next mail-kit tag; each consumer bumps its tag in its own session.";

let studio: TestStudio;
let browser: Browser;
let origin: string;
const pageErrors: string[] = [];

afterEach(() => {
  expect(pageErrors.splice(0)).toEqual([]);
});

interface Mocks {
  /** Bodies the page sent to `PUT /api/templates/...`. */
  readonly puts: unknown[];
  /** Answers the next PUT instead of the real store, once. */
  nextPut: ((route: PageRoute) => Promise<void>) | null;
  shipOk: boolean;
}

/**
 * A page with no network but the studio. Saves reach the real store unless `nextPut` is
 * set; ship is mocked, since the real one rebuilds and verifies the templates in git.
 */
async function openPage(
  width: number,
  height: number,
): Promise<{ page: Page; context: BrowserContext; mocks: Mocks }> {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: "light" });
  const mocks: Mocks = { puts: [], nextPut: null, shipOk: true };
  const json = (route: PageRoute, status: number, body: unknown) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  await context.route("**/*", async (route) => {
    const request = route.request();
    if (request.url().startsWith("about:")) return route.continue();
    const target = new URL(request.url());
    if (target.origin !== origin) return route.abort();
    if (target.pathname === "/api/ship") {
      if (request.method() === "GET") return json(route, 200, { files: shipFiles });
      return mocks.shipOk
        ? json(route, 200, {
            branch: "studio/20261201-093000",
            url: "https://github.com/example/mail-kit/pull/7",
            notice,
          })
        : json(route, 500, {
            error: {
              code: "ship_failed",
              message: 'Ship failed at the step "verify".',
              step: "verify",
              output: "src/templates/demo.ts differs from its files",
            },
          });
    }
    if (target.pathname.startsWith("/api/templates/") && request.method() === "PUT") {
      mocks.puts.push(request.postDataJSON());
      const answer = mocks.nextPut;
      mocks.nextPut = null;
      if (answer) return answer(route);
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  return { page, context, mocks };
}

async function rendered(page: Page): Promise<void> {
  await page.waitForFunction(() => Number(document.body.dataset.renders ?? 0) >= 1);
}

async function openEditor(width = 1280, height = 800) {
  const opened = await openPage(width, height);
  await opened.page.goto(`${origin}/t/demo/magic-link`);
  await rendered(opened.page);
  return opened;
}

const frame = (page: Page) => page.frameLocator("#viewer-frame");
const visible = (locator: Locator) => locator.waitFor({ state: "visible", timeout: 5000 });
const hidden = (locator: Locator) => locator.waitFor({ state: "hidden", timeout: 5000 });
const text = (locator: Locator) => expect.poll(() => locator.textContent(), { timeout: 5000 });
const enabled = (locator: Locator) => expect.poll(() => locator.isEnabled(), { timeout: 5000 });
const count = (locator: Locator) => expect.poll(() => locator.count(), { timeout: 5000 });
const classes = (locator: Locator) =>
  expect.poll(async () => (await locator.getAttribute("class")) ?? "", { timeout: 5000 });

/** Proof screenshots, written only when `MAIL_KIT_STUDIO_SHOTS` names a folder. */
async function shot(page: Page, name: string): Promise<void> {
  const folder = process.env.MAIL_KIT_STUDIO_SHOTS;
  if (folder) await page.screenshot({ path: join(folder, `${name}.png`) });
}

async function boxes(locator: Locator): Promise<{ name: string; width: number; height: number }[]> {
  return locator.evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      const name = element.getAttribute("aria-label") ?? element.textContent?.trim() ?? "";
      return { name, width: box.width, height: box.height };
    }),
  );
}

beforeAll(async () => {
  studio = await startTestStudio({
    files: { "templates/demo/magic-link.json": `${JSON.stringify(magicLink, null, 2)}\n` },
  });
  origin = studio.studio.ctx.origin;
  browser = await launch();
}, 60_000);

afterAll(async () => {
  await browser?.close();
  await studio?.close();
});

describe("editor (F11.1 to F11.4)", { timeout: 30_000 }, () => {
  it("F11.1: a field change reaches the sandboxed viewer within 500 ms; light, dark, 600, 390, text", async () => {
    const { page, context } = await openEditor();
    try {
      const iframe = page.locator("#viewer-frame");
      expect(await iframe.getAttribute("sandbox")).toBe("");
      await text(frame(page).locator("h1").first()).toContain("Votre lien de connexion");

      const heading = page.locator('[data-block="0"] [data-block-field="text"]');
      const delay = Number(
        /RENDER_DELAY = (\d+)/.exec(await readFile("studio/public/app.js", "utf8"))?.[1],
      );
      expect(delay).toBeLessThanOrEqual(300);
      const before = await page.evaluate(() => Number(document.body.dataset.renders));
      await heading.fill("Nouveau titre");
      await frame(page).locator("h1", { hasText: "Nouveau titre" }).waitFor({ timeout: 5000 });
      expect(await page.evaluate(() => Number(document.body.dataset.renders))).toBe(before + 1);

      const cardColour = () =>
        frame(page)
          .locator(".mk-card")
          .first()
          .evaluate((element) => getComputedStyle(element).backgroundColor);
      expect(await cardColour()).toBe("rgb(255, 255, 255)");
      await page.getByRole("tab", { name: "Dark" }).click();
      await expect.poll(cardColour).toBe("rgb(20, 51, 46)");
      await page.getByRole("tab", { name: "Light" }).click();
      await expect.poll(cardColour).toBe("rgb(255, 255, 255)");

      await page.getByRole("tab", { name: "390" }).click();
      expect((await iframe.boundingBox())?.width).toBe(390);
      await page.getByRole("tab", { name: "600" }).click();
      expect((await iframe.boundingBox())?.width).toBe(600);

      await page.getByRole("tab", { name: "Text" }).click();
      await visible(page.locator("#viewer-text"));
      await hidden(iframe);
      expect(await page.locator("#viewer-text").textContent()).toContain("Nouveau titre");
    } finally {
      await context.close();
    }
  });

  it("F11.2: checks show the size and contrast; an error highlights its block and disables Save", async () => {
    const { page, context } = await openEditor();
    try {
      const checks = page.locator("#checks");
      await text(checks).toMatch(/\d+\.\d KB of 60 KB/);
      expect(await checks.textContent()).toContain("text on card 16.2:1");
      expect(await checks.textContent()).toContain("0 errors");
      await checks.getByRole("button", { name: "All pairs" }).click();
      await visible(checks.getByText("dark: text on card"));

      const save = page.locator('header [data-action="save"]');
      await page.locator('[data-block="0"] [data-block-field="text"]').fill("Titre");
      await enabled(save).toBe(true);

      const button = page.locator('[data-block="2"]');
      await button.getByRole("button", { name: "Expand" }).click();
      await button.locator('[data-block-field="url"]').fill("javascript:{{url}}");
      await classes(button).toContain("ring-destructive");
      expect(await button.evaluate((card) => getComputedStyle(card).boxShadow)).toContain(
        "0px 0px 0px 2px",
      );
      await visible(button.locator('[data-error-for="url"]'));
      await enabled(save).toBe(false);
      expect(await page.locator("#error-list").textContent()).toContain("Block 3 (button) · url");
      expect(await checks.textContent()).toContain("1 error");

      await button.locator('[data-block-field="url"]').fill("{{url}}");
      await classes(button).not.toContain("ring-destructive");
      await enabled(save).toBe(true);
    } finally {
      await context.close();
    }
  });

  it("F11.3: adds every block type, sets `when`, moves, deletes, edits inline runs", async () => {
    const { page, context } = await openEditor();
    try {
      for (const type of ["heading", "paragraph", "button", "link", "code", "note", "divider"]) {
        await page.locator("#add-block").click();
        await page.locator(`[data-add="${type}"]`).click();
      }
      await count(page.locator("[data-block]")).toBe(10);
      await text(page.locator("#block-count")).toBe("· 10");

      const paragraph = page.locator('[data-block="1"]');
      await paragraph.getByRole("button", { name: "Expand" }).click();
      await paragraph.getByRole("button", { name: "Add run" }).click();
      await paragraph.getByLabel("Run 2 kind").selectOption("bold");
      await paragraph.getByLabel("Run 2 text").fill("en gras");
      await paragraph.getByRole("button", { name: "Add run" }).click();
      await paragraph.getByLabel("Run 3 kind").selectOption("link");
      await paragraph.getByLabel("Run 3 text").fill("aide");
      await paragraph.getByLabel("Run 3 URL").fill("https://example.com/help");

      const fill = async (index: number, field: string, value: string) =>
        page.locator(`[data-block="${index}"] [data-block-field="${field}"]`).fill(value);
      await fill(3, "text", "Second titre");
      await page.locator('[data-block="4"]').getByLabel("Run 1 text").fill("Texte");
      await fill(5, "label", "Ouvrir");
      await fill(5, "url", "https://example.com/open");
      await fill(6, "lead", "Ou ici :");
      await fill(6, "url", "https://example.com/here");
      await fill(7, "code", "AB12CD");
      await page.locator('[data-block="8"]').getByLabel("Run 1 text").fill("Une note");

      await page.locator('[data-block="7"] [data-block-field="when"]').selectOption("url");
      await text(page.locator('[data-block="7"] header')).toContain("when url");

      await count(frame(page).locator("strong", { hasText: "en gras" })).toBe(1);
      expect(await frame(page).locator('a[href="https://example.com/help"]').count()).toBe(1);
      expect(await frame(page).locator("body").textContent()).toContain("AB12CD");

      const typeAt = (index: number) =>
        page.locator(`[data-block="${index}"] .badge`).first().textContent();
      await page.getByRole("button", { name: "Block 10 actions" }).click();
      await page.locator('[data-block="9"]').getByRole("menuitem", { name: "Move up" }).click();
      expect(await typeAt(8)).toBe("divider");
      expect(await typeAt(9)).toBe("note");
      await page.getByRole("button", { name: "Block 9 actions" }).click();
      await page.locator('[data-block="8"]').getByRole("menuitem", { name: "Move down" }).click();
      expect(await typeAt(9)).toBe("divider");
      await page.getByRole("button", { name: "Block 10 actions" }).click();
      await page.locator('[data-block="9"]').getByRole("menuitem", { name: "Delete" }).click();
      await count(page.locator("[data-block]")).toBe(9);
      await enabled(page.locator('header [data-action="save"]')).toBe(true);
    } finally {
      await context.close();
    }
  });

  it("F11.4: a typed {{name}} joins the variables with an empty sample; an unused one blocks Save", async () => {
    const { page, context } = await openEditor();
    try {
      await page
        .locator('[data-block="0"] [data-block-field="text"]')
        .fill("Bonjour {{firstName}}");
      const variable = page.locator('[data-variable="firstName"]');
      await visible(variable);
      expect(await variable.locator("input").inputValue()).toBe("");
      expect(await variable.textContent()).toContain("used in 1 block");
      await variable.locator("input").fill("Camille");
      await text(frame(page).locator("h1").first()).toContain("Bonjour Camille");

      const save = page.locator('header [data-action="save"]');
      await enabled(save).toBe(true);
      await page.getByRole("button", { name: "Block 3 actions" }).click();
      await page.locator('[data-block="2"]').getByRole("menuitem", { name: "Delete" }).click();
      await text(page.locator('[data-variable="url"]')).toContain("unused");
      await enabled(save).toBe(false);
      await page.getByRole("button", { name: "Remove url" }).click();
      await count(page.locator('[data-variable="url"]')).toBe(0);
      await enabled(save).toBe(true);
    } finally {
      await context.close();
    }
  });

  it("Save sends the loaded hash; a 409 offers to reload; leaving with changes prompts", async () => {
    const file = join(studio.repository.root, "templates/demo/magic-link.json");
    const original = await readFile(file);
    const { page, context, mocks } = await openEditor();
    try {
      const save = page.locator('header [data-action="save"]');
      const subject = page.locator("#field-subject");
      await subject.fill("Un autre sujet");
      await enabled(save).toBe(true);
      await save.click();
      await enabled(save).toBe(false);
      expect(mocks.puts).toHaveLength(1);
      const sent = mocks.puts[0] as { template: Template; hash: string };
      expect(sent.hash).toBe(createHash("sha256").update(original).digest("hex"));
      expect(sent.template.subject).toBe("Un autre sujet");
      await expect
        .poll(async () => JSON.parse(await readFile(file, "utf8")).subject)
        .toBe("Un autre sujet");

      // An edit typed while the save is on its way keeps the page unsaved.
      let release = (): void => undefined;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      let arrived = (): void => undefined;
      const reached = new Promise<void>((resolve) => {
        arrived = resolve;
      });
      mocks.nextPut = async (route) => {
        arrived();
        await held;
        await route.continue();
      };
      await subject.fill("Pendant la sauvegarde");
      await enabled(save).toBe(true);
      await save.click();
      await reached;
      await subject.fill("Après la sauvegarde");
      release();
      await expect
        .poll(async () => JSON.parse(await readFile(file, "utf8")).subject)
        .toBe("Pendant la sauvegarde");
      await enabled(save).toBe(true);

      // Changed on disk elsewhere: the real store answers 409.
      const onDisk = JSON.parse(await readFile(file, "utf8"));
      await writeFile(file, `${JSON.stringify({ ...onDisk, name: "Ailleurs" }, null, 2)}\n`);
      await save.click();
      await text(page.locator("#notice")).toContain("This template changed on disk");
      await visible(page.getByRole("button", { name: "Reload" }));

      const dialog = new Promise<string>((resolve) => {
        page.once("dialog", (prompt) => {
          resolve(prompt.type());
          void prompt.dismiss();
        });
      });
      await page.close({ runBeforeUnload: true });
      expect(await dialog).toBe("beforeunload");
    } finally {
      await context.close();
      await writeFile(file, original);
    }
  });

  it("a save the studio never answers is shown and can be retried; a 422 lands on its block", async () => {
    const file = join(studio.repository.root, "templates/demo/magic-link.json");
    const original = await readFile(file);
    const { page, context, mocks } = await openEditor();
    try {
      const save = page.locator('header [data-action="save"]');
      await page.locator("#field-subject").fill("Sans réponse");
      await enabled(save).toBe(true);
      mocks.nextPut = (route) => route.abort("connectionreset");
      await save.click();
      await text(page.locator("#notice")).toContain("The studio did not answer");
      await enabled(save).toBe(true);
      await save.click();
      await expect
        .poll(async () => JSON.parse(await readFile(file, "utf8")).subject)
        .toBe("Sans réponse");
      await enabled(save).toBe(false);

      await page.locator("#field-subject").fill("Refusé");
      mocks.nextPut = (route) =>
        route.fulfill({
          status: 422,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "invalid_template",
              message: "The template is not valid.",
              errors: [{ field: "blocks.2.label", message: "A label is required." }],
            },
          }),
        });
      await save.click();
      const card = page.locator('[data-block="2"]');
      await classes(card).toContain("ring-destructive");
      await text(card).toContain("A label is required.");
      await expect
        .poll(() => card.locator('[aria-invalid="true"]').getAttribute("data-block-field"))
        .toBe("label");
      await text(page.locator("#error-list")).toContain("Block 3 (button) · label");
    } finally {
      await context.close();
      await writeFile(file, original);
    }
  });
});

describe("creator (F11.6)", { timeout: 30_000 }, () => {
  it("F11.6: an id already used is refused; a new one opens the editor on its start", async () => {
    const { page, context } = await openPage(1280, 800);
    const create = () =>
      page.locator("form#creator").getByRole("button", { name: "Create" }).click();
    try {
      await page.goto(`${origin}/new`);
      expect(await page.locator("#project").inputValue()).toBe("demo");
      await page.locator("#id").fill("magic-link");
      await page.locator("#name").fill("Copie");
      await create();
      await text(page.locator('[data-error-for="id"]')).toBe("magic-link is already used in demo.");

      const refused = await page.goto(
        `${origin}/t/demo/magic-link?start=blank&name=X&theme=majordome&lang=fr`,
      );
      expect(refused?.status()).toBe(409);
      expect(await page.locator('[data-error-for="id"]').textContent()).toContain("already used");

      const missing = await page.goto(
        `${origin}/t/demo/fresh?start=copy&copy=demo/missing&name=X&theme=majordome&lang=fr`,
      );
      expect(missing?.status()).toBe(400);
      expect(await page.locator('[data-error-for="start"]').textContent()).toBe(
        "demo/missing does not exist.",
      );

      await page.goto(`${origin}/new`);
      await page.locator("#id").fill("welcome-back");
      await page.locator("#name").fill("Bon retour");
      await page.locator('input[name="start"][value="sample"]').check();
      await page.locator("#sample").selectOption("code");
      await create();
      await page.waitForURL(/\/t\/demo\/welcome-back\?/);
      await rendered(page);
      expect(await page.locator("#template-name").textContent()).toBe("Bon retour");
      await visible(page.locator("#unsaved-badge"));
      await enabled(page.locator('header [data-action="save"]')).toBe(true);
      await text(page.locator("#checks")).toContain("0 errors");

      await page.goto(`${origin}/new`);
      await page.locator("#project").selectOption("");
      await page.locator("#new-project").fill("dream-studio");
      await page.locator("#id").fill("sign-in");
      await page.locator("#name").fill("Sign in");
      await page.locator("#theme").selectOption("dream-studio");
      await page.locator("#lang").selectOption("en");
      await page.locator('input[name="start"][value="copy"]').check();
      await create();
      await page.waitForURL(/\/t\/dream-studio\/sign-in\?/);
      await rendered(page);
      expect(await page.locator("#field-subject").inputValue()).toBe(magicLink.subject);
    } finally {
      await context.close();
    }
  });

  it("T27: the default project, theme and copy are the first real ones, not example", () => {
    const html = creatorPage({
      templates: [
        { project: "example", id: "welcome" },
        { project: "majordome", id: "magic-link" },
      ],
      themes: ["dream-studio", "majordome"],
      samples: ["magic-link"],
    });
    expect(html).toContain('<option value="majordome" selected>majordome</option>');
    expect(html).not.toContain('<option value="example" selected>');
    expect(html).toContain('<option value="majordome/magic-link" selected>');
    expect(html.match(/ selected>/g)).toHaveLength(4);
  });

  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ] as const) {
    it(`T27 ${width}: only the chosen start card looks selected`, async () => {
      const { page, context } = await openPage(width, height);
      try {
        await page.goto(`${origin}/new`);
        const looks = () =>
          page.locator("label[data-start]").evaluateAll((labels) =>
            labels.map((label) => ({
              start: (label as HTMLElement).dataset.start,
              border: getComputedStyle(label).borderColor,
            })),
          );
        const selected = async () => {
          const all = await looks();
          const plain = all.find(({ start }) => start === "blank")?.border;
          return all.filter(({ border }) => border !== plain).map(({ start }) => start);
        };
        expect(await page.locator('input[name="start"]:checked').inputValue()).toBe("copy");
        await expect.poll(selected, { timeout: 5000 }).toEqual(["copy"]);
        await shot(page, `new-${width}`);
        await page.locator('input[name="start"][value="sample"]').check();
        await expect.poll(selected, { timeout: 5000 }).toEqual(["sample"]);
      } finally {
        await context.close();
      }
    });
  }
});

describe("phone and ship (F11.8, F12.4)", { timeout: 30_000 }, () => {
  it("F11.8: at 390 × 844, Edit and Preview tabs, 16 px fields, no sideways scroll, Save sticky", async () => {
    const { page, context } = await openEditor(390, 844);
    try {
      await visible(page.getByRole("tab", { name: "Edit" }));
      await hidden(page.locator("#panel-preview"));
      await visible(page.locator("#panel-edit"));
      const sizes = await page
        .locator("#panel-edit input:visible, #panel-edit select:visible")
        .evaluateAll((fields) =>
          fields.map((field) => ({
            field: field.id || field.getAttribute("aria-label"),
            size: Number.parseFloat(getComputedStyle(field).fontSize),
          })),
        );
      expect(sizes.length).toBeGreaterThan(3);
      expect(sizes.filter(({ size }) => size < 16)).toEqual([]);
      const overflow = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
      expect(await overflow()).toBe(0);

      await visible(page.locator('.fixed [data-action="save"]'));
      await hidden(page.locator('header [data-action="save"]'));

      await page.getByRole("tab", { name: "Preview" }).click();
      await visible(page.locator("#panel-preview"));
      await hidden(page.locator("#panel-edit"));
      await page.getByRole("tab", { name: "390" }).click();
      expect(await overflow()).toBe(0);
      await text(frame(page).locator("h1").first()).toContain("Votre lien de connexion");
    } finally {
      await context.close();
    }
  });

  it("T27: at 390 × 844, tabs, block buttons, menu items and the breadcrumb are 44 px; summaries keep their text; the viewer controls fit one row", async () => {
    const { page, context } = await openEditor(390, 844);
    try {
      const small = (list: { height: number }[]) => list.filter(({ height }) => height < 44);
      expect(small(await boxes(page.locator("#phone-tabs [role=tab]")))).toEqual([]);
      expect(small(await boxes(page.locator('main a[href="/"]')))).toEqual([]);
      expect(
        small(
          await boxes(page.locator("#blocks [data-block] > header button:not([role=menuitem])")),
        ),
      ).toEqual([]);

      await page.getByRole("button", { name: "Block 3 actions" }).click();
      const items = page.locator('[data-block="2"] [role=menuitem]');
      await visible(items.first());
      await expect.poll(async () => small(await boxes(items)), { timeout: 5000 }).toEqual([]);
      await page.keyboard.press("Escape");

      const card = page.locator('[data-block="2"]');
      if ((await card.getByRole("button", { name: "Expand" }).count()) > 0) {
        await card.getByRole("button", { name: "Expand" }).click();
      }
      await card.locator("select[data-when]").selectOption("url");
      await visible(card.locator("header .badge", { hasText: "when url" }));
      const summary = card.locator("[data-summary]");
      expect((await summary.boundingBox())?.width).toBeGreaterThan(200);
      expect(await summary.textContent()).toBe("Me connecter → {{url}}");
      await shot(page, "editor-edit-390");

      await page.getByRole("tab", { name: "Preview" }).click();
      await page
        .getByRole("tab", { name: "Preview", selected: true })
        .waitFor({ state: "visible", timeout: 5000 });
      const options = page.locator("[data-viewer-option]");
      const tops = await options.evaluateAll((buttons) =>
        buttons.map((button) => Math.round(button.getBoundingClientRect().top)),
      );
      expect(new Set(tops).size).toBe(1);
      expect(small(await boxes(options))).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBe(0);
      await shot(page, "editor-preview-390");
    } finally {
      await context.close();
    }
  });

  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ] as const) {
    it(`T27: at ${width}, a sample the render refuses shows on its variable and its block, and blocks Save`, async () => {
      const { page, context } = await openEditor(width, height);
      try {
        const sample = page.locator('[data-sample="url"]');
        await sample.fill("ftp://bad.example.com/x");
        const card = page.locator('[data-block="2"]');
        await classes(card).toContain("ring-destructive");
        const sampleError = page.locator('[data-variable="url"] [data-error-for="sample"]');
        await visible(sampleError);
        expect(await sampleError.textContent()).toMatch(/^Refused in block 3 \(button\) url: /);
        expect(await sample.getAttribute("aria-invalid")).toBe("true");
        expect(await card.locator('[data-error-for="url"]').textContent()).toContain(
          "(from the sample of url, saved with the template)",
        );
        const save = page.locator(
          width < 640 ? '.fixed [data-action="save"]' : 'header [data-action="save"]',
        );
        await enabled(save).toBe(false);
        await card.scrollIntoViewIfNeeded();
        await shot(page, `error-block-${width}`);
        await sample.scrollIntoViewIfNeeded();
        await shot(page, `error-sample-${width}`);

        await sample.fill(url);
        await classes(card).not.toContain("ring-destructive");
        await hidden(sampleError);
        expect(await sample.getAttribute("aria-invalid")).toBeNull();
        await enabled(save).toBe(true);
      } finally {
        await context.close();
      }
    });
  }

  it("F12.4: Ship lists the files, then shows the pull request's URL and the release notice", async () => {
    const { page, context, mocks } = await openEditor(390, 844);
    try {
      await page.getByRole("button", { name: "More actions: Ship, rename, delete" }).click();
      await page.getByRole("menuitem", { name: "Ship…" }).click();
      const sheet = page.locator("#ship-sheet");
      await expect
        .poll(() => sheet.locator("[data-ship-files] li").allTextContents())
        .toEqual(shipFiles);
      await sheet.getByRole("button", { name: "Open pull request" }).click();
      await text(sheet.locator("[data-ship-url]")).toBe(
        "https://github.com/example/mail-kit/pull/7",
      );
      expect(await sheet.locator("[data-ship-notice]").textContent()).toBe(notice);
      expect(await sheet.locator("[data-ship-notice]").isVisible()).toBe(true);
      await shot(page, "ship-notice-390");
      await sheet.getByRole("button", { name: "Close" }).click();
      await hidden(sheet);

      mocks.shipOk = false;
      await page.setViewportSize({ width: 1280, height: 800 });
      await text(page.locator("header [data-ship-count]")).toBe("2 files");
      await page.locator('header .btn[data-action="ship"]').click();
      await enabled(sheet.getByRole("button", { name: "Open pull request" })).toBe(true);
      await sheet.getByRole("button", { name: "Open pull request" }).click();
      await text(sheet.locator("[data-ship-step]")).toBe('Failed at the step "verify".');
      expect(await sheet.locator("pre").textContent()).toContain("differs from its files");

      mocks.shipOk = true;
      await sheet.getByRole("button", { name: "Open pull request" }).click();
      await visible(sheet.locator("[data-ship-notice]"));
      expect(await sheet.locator("[data-ship-notice]").textContent()).toBe(notice);
      await shot(page, "ship-notice-1280");
    } finally {
      await context.close();
    }
  });
});
