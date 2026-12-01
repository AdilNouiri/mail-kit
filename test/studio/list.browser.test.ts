import { chromium } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { findBrowser } from "../../scripts/preview.ts";
import type { TemplatesData } from "../../studio/types.ts";
import { startTestStudio, type TestStudio } from "./helpers.ts";

// T20 builds templatesData in parallel: its module is replaced here by a stub (T22 decisions).
const data: TemplatesData = vi.hoisted(() => ({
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
          usedBy: [],
        },
        {
          id: "booking-confirmed-with-a-very-long-identifier-for-wrapping",
          name: "Réservation confirmée avec un nom particulièrement long pour tester le retour à la ligne",
          theme: "majordome",
          lang: "fr",
          variables: 5,
          changed: true,
          usedBy: ["majordome-app", "another-consumer-name"],
        },
      ],
    },
    {
      id: "example",
      templates: [
        {
          id: "welcome",
          name: "Welcome",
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
      file: "app/src/features/bookings/a-deeply-nested-folder/mail.tsx",
      line: 48,
      subject: "Votre réservation est confirmée",
    },
    {
      repository: "majordome-app",
      file: "app/src/features/pro/notify.ts",
      line: 31,
      subject: null,
    },
  ],
  otherSenders: [
    {
      name: "dream-studio",
      path: "/example/ventures/dream-studio",
      dependencies: ["resend", "nodemailer"],
    },
  ],
  roots: [
    { path: "/example", found: true },
    { path: "/example/a/very/long/path/that/does/not/exist/anywhere", found: false },
  ],
  warnings: [],
  scannedAt: "2026-12-01T09:30:00.000Z",
}));
vi.mock("../../studio/routes/templates.ts", () => ({
  routes: [],
  templatesData: () => Promise.resolve(data),
}));

const chromePath = findBrowser();

describe.skipIf(chromePath === null)("studio list page in a browser", () => {
  let studio: TestStudio;
  let browser: Awaited<ReturnType<typeof chromium.launch>>;

  beforeAll(async () => {
    studio = await startTestStudio();
    browser = await chromium.launch({
      executablePath: chromePath ?? undefined,
      headless: true,
      args: ["--mute-audio", "--hide-scrollbars", "--disable-gpu"],
    });
  });
  afterAll(async () => {
    await browser?.close();
    await studio?.close();
  });

  const phones = [
    { name: "390 x 844", width: 390, height: 844 },
    { name: "375 x 667", width: 375, height: 667 },
    { name: "360 x 740", width: 360, height: 740 },
  ];

  async function open(width: number, height: number, touch: boolean) {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: touch ? 3 : 1,
      hasTouch: touch,
      isMobile: touch,
    });
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${studio.port}/`, { waitUntil: "load" });
    return { context, page };
  }

  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ] as const) {
    it(`T27 ${width}: no consumer found on a project nobody uses; sender paths under their root`, async () => {
      const { context, page } = await open(width, height, width < 640);
      try {
        const example = page.locator("[data-project='example'] header p");
        expect(await example.textContent()).toBe("1 template · no consumer found");
        expect(await example.isVisible()).toBe(true);
        expect(await page.locator("[data-project='majordome'] header p").textContent()).toBe(
          "2 templates",
        );
        const sender = page.locator("#other-senders .item p");
        expect(await sender.textContent()).toBe("ventures/dream-studio");
        expect(await page.locator("main").textContent()).not.toContain("/example/ventures");
        const folder = process.env.MAIL_KIT_STUDIO_SHOTS;
        if (folder) await page.screenshot({ path: `${folder}/list-${width}.png`, fullPage: true });
      } finally {
        await context.close();
      }
    });
  }

  for (const phone of phones) {
    it(`F10.7 ${phone.name}: no sideways scroll and every action at least 44 x 44`, async () => {
      const { context, page } = await open(phone.width, phone.height, true);
      try {
        const overflow = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
        }));
        expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);
        const small = await page.evaluate(() => {
          const found: string[] = [];
          for (const element of document.querySelectorAll("a, button")) {
            const box = element.getBoundingClientRect();
            if (box.width === 0 || box.height === 0) continue;
            if (box.width < 44 || box.height < 44) {
              found.push(`${element.outerHTML.slice(0, 80)} ${box.width}x${box.height}`);
            }
          }
          return found;
        });
        expect(small).toEqual([]);
        expect(await page.locator("#rescan").isVisible()).toBe(true);
        expect(await page.locator("#rescan span").isVisible()).toBe(false);
        expect(await page.getByText("not editable here").first().isVisible()).toBe(true);
      } finally {
        await context.close();
      }
    });
  }

  it("F10.2 desktop 1280 x 800: rows, badges and the right column", async () => {
    const { context, page } = await open(1280, 800, false);
    try {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      );
      expect(overflow).toBe(true);
      expect(await page.locator("[data-project='majordome'] a.item").count()).toBe(2);
      expect(await page.getByText("changed", { exact: true }).count()).toBe(1);
      expect(await page.getByText("adoption pending").count()).toBe(1);
      expect(await page.getByText("used by majordome-app, another-consumer-name").count()).toBe(1);
      expect(await page.locator("#rescan span").isVisible()).toBe(true);
      const project = await page.locator("[data-project='majordome']").boundingBox();
      const code = await page.locator("[data-code-project='majordome-app']").boundingBox();
      expect(project).not.toBeNull();
      expect(code).not.toBeNull();
      expect(code?.x ?? 0).toBeGreaterThan((project?.x ?? 0) + (project?.width ?? 0));
    } finally {
      await context.close();
    }
  });

  it("F10.4 Rescan posts /api/scan with fetch then reloads", async () => {
    const { context, page } = await open(1280, 800, false);
    try {
      let posts = 0;
      let contentType: string | undefined;
      await page.route("**/api/scan", async (route) => {
        posts += 1;
        contentType = route.request().headers()["content-type"];
        await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      });
      const reloaded = page.waitForEvent("load");
      await page.locator("#rescan").click();
      await reloaded;
      expect(posts).toBe(1);
      expect(contentType).toContain("application/json");
    } finally {
      await context.close();
    }
  });

  it("F10.4 a failed Rescan shows the message and does not reload", async () => {
    const { context, page } = await open(1280, 800, false);
    try {
      await page.route("**/api/scan", (route) =>
        route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "internal", message: "Scan failed." } }),
        }),
      );
      await page.locator("#rescan").click();
      await page.locator("#rescan-status").waitFor({ state: "visible" });
      expect(await page.locator("#rescan-status").textContent()).toBe("Scan failed.");
      expect(await page.locator("#rescan").isEnabled()).toBe(true);
    } finally {
      await context.close();
    }
  });
});
