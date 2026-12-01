import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { scan } from "../../studio/scan.ts";
import type { ScanContext, ScanResult } from "../../studio/types.ts";
import { git, testEnv, testNow } from "./helpers.ts";

const ctx: ScanContext = { git: "git", env: testEnv(), now: testNow };

let base: string;

async function makeRepo(
  dir: string,
  files: Record<string, string>,
  { commit = true } = {},
): Promise<void> {
  await mkdir(dir, { recursive: true });
  await git(dir, ["init", "--quiet"]);
  const entries = Object.entries(files);
  const folders = new Set(entries.map(([path]) => dirname(join(dir, path))));
  for (const folder of folders) await mkdir(folder, { recursive: true });
  for (let i = 0; i < entries.length; i += 250) {
    await Promise.all(
      entries.slice(i, i + 250).map(([path, content]) => writeFile(join(dir, path), content)),
    );
  }
  if (commit) await git(dir, ["add", "-A"]);
}

const consumerFiles: Record<string, string> = {
  "package.json": JSON.stringify({
    dependencies: { "mail-kit": "github:example-owner/mail-kit#v0.1.2" },
  }),
  "src/auth.ts": [
    'import { magicLink, welcomeNote as welcome } from "mail-kit/templates/majordome";',
    'import { unusedOne } from "mail-kit/templates/majordome";',
    'import { themes } from "mail-kit";',
    "",
    "export function send(values: Record<string, string>) {",
    "  renderTemplate(themes.majordome, magicLink, values);",
    "  return renderTemplate(getTheme(1), welcome, values);",
    "}",
  ].join("\n"),
  "src/direct.ts": [
    'import { renderMail } from "mail-kit";',
    'const SUBJECT = "Your invoice";',
    "export const a = renderMail(theme, { subject: 'Hello (world)', blocks: [] });",
    "export const b = renderMail(theme, { subject: SUBJECT, blocks: [] });",
    ["export const c = renderMail(theme, { subject: `Hi $", "{name}`, blocks: [] });"].join(""),
    "export const d = renderMail(theme, { subject: compute(), blocks: [] });",
  ].join("\n"),
  "src/ns.ts": [
    'import * as kit from "mail-kit";',
    '// renderMail(theme, { subject: "In a line comment" });',
    "/* renderMail(theme, {",
    '     subject: "In a block comment" }); */',
    'export const e = kit.renderMail(theme, { subject: "Via namespace", blocks: [] });',
    'export const f = "https://example.com"; renderMail(theme, { subject: "After a URL" });',
  ].join("\n"),
  "apps/web/package.json": JSON.stringify({ devDependencies: { resend: "4.0.0" } }),
};

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "mail-kit-scan-"));
  await makeRepo(join(base, "consumer"), consumerFiles);
  await makeRepo(join(base, "sender"), {
    "package.json": JSON.stringify({ dependencies: { resend: "4.0.0", nodemailer: "6.0.0" } }),
    "src/mail.ts": 'renderMail("not ours");',
  });
  await makeRepo(join(base, "nested", "group", "other"), {
    "package.json": JSON.stringify({ dependencies: { resend: "4.0.0" } }),
  });
  await makeRepo(join(base, "skipme.noindex", "hidden"), {
    "package.json": JSON.stringify({ dependencies: { resend: "4.0.0" } }),
  });
  await makeRepo(join(base, "node_modules", "pkg"), {
    "package.json": JSON.stringify({ dependencies: { resend: "4.0.0" } }),
  });
  await makeRepo(join(base, "feature-wt"), {
    "package.json": JSON.stringify({ dependencies: { resend: "4.0.0" } }),
  });
  await makeRepo(join(base, "a", "b", "c", "deep"), {
    "package.json": JSON.stringify({ dependencies: { resend: "4.0.0" } }),
  });
  await mkdir(join(base, "real"), { recursive: true });
  await symlink(join(base, "sender"), join(base, "linked"));
});

afterAll(async () => {
  await rm(base, { recursive: true, force: true });
});

describe("scan", () => {
  let result: ScanResult;
  let elapsed: number;

  beforeAll(async () => {
    const start = performance.now();
    result = await scan([base], ctx);
    elapsed = performance.now() - start;
  });

  it("F10.4: finds a consumer, its installed tag and the names it renders", () => {
    expect(result.scannedAt).toBe("2026-12-01T09:30:00.000Z");
    expect(result.roots).toEqual([{ path: base, found: true }]);
    expect(result.consumers).toHaveLength(1);
    const consumer = result.consumers[0];
    expect(consumer?.name).toBe("consumer");
    expect(consumer?.packageJson).toBe("package.json");
    expect(consumer?.version).toBe("github:example-owner/mail-kit#v0.1.2");
    expect(consumer?.tag).toBe("v0.1.2");
    expect(consumer?.imports).toEqual([
      { project: "majordome", names: ["magicLink", "welcomeNote"], file: "src/auth.ts", line: 1 },
    ]);
  });

  it("F10.5: lists renderMail calls with file, line and a literal or constant subject", () => {
    const calls = result.codeMails.map((m) => [m.repository, m.file, m.line, m.subject]);
    expect(calls).toEqual([
      ["consumer", "src/direct.ts", 3, "Hello (world)"],
      ["consumer", "src/direct.ts", 4, "Your invoice"],
      ["consumer", "src/direct.ts", 5, null],
      ["consumer", "src/direct.ts", 6, null],
      ["consumer", "src/ns.ts", 5, "Via namespace"],
      ["consumer", "src/ns.ts", 6, "After a URL"],
    ]);
  });

  it("F10.6: lists a repository that sends without mail-kit with its dependencies", () => {
    expect(result.otherSenders.find((s) => s.name === "sender")).toEqual({
      name: "sender",
      path: join(base, "sender"),
      dependencies: ["resend", "nodemailer"],
    });
  });

  it("finds a repository at depth 3 and not at depth 4", () => {
    const depth3 = join(base, "nested", "group", "other");
    expect(result.otherSenders.map((s) => s.path)).toContain(depth3);
    expect(result.otherSenders.map((s) => s.path)).not.toContain(join(base, "a", "b", "c", "deep"));
  });

  it("skips node_modules, .noindex, -wt, symbolic links and depth over 3", () => {
    const paths = [
      ...result.consumers.map((c) => c.path),
      ...result.otherSenders.map((s) => s.path),
    ];
    expect(paths.sort()).toEqual(
      [join(base, "consumer"), join(base, "nested", "group", "other"), join(base, "sender")].sort(),
    );
    expect(result.warnings).toEqual([]);
  });

  it("a scan of the fixtures takes under 2 s", () => {
    expect(elapsed).toBeLessThan(2000);
  });
});

describe("scan edge cases", () => {
  it("F10 edge: a missing root is reported and the scan goes on", async () => {
    const missing = join(base, "no-such-root");
    const result = await scan([missing, join(base, "consumer")], ctx);
    expect(result.roots).toEqual([
      { path: missing, found: false },
      { path: join(base, "consumer"), found: true },
    ]);
    expect(result.consumers).toHaveLength(1);
  });

  it("F10 edge: an unreadable repository becomes a warning, never a throw", async () => {
    const root = await mkdtemp(join(tmpdir(), "mail-kit-scan-bad-"));
    try {
      await mkdir(join(root, "broken", ".git"), { recursive: true });
      const result = await scan([root], ctx);
      expect(result.consumers).toEqual([]);
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]?.name).toBe("broken");
      expect(result.warnings[0]?.message).toMatch(/Cannot read the repository/);

      const noGit = await scan([root], { ...ctx, git: join(root, "no-such-git") });
      expect(noGit.warnings[0]?.message).toMatch(/Cannot read the repository/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  async function bigRepo(root: string, sources: number): Promise<void> {
    const files: Record<string, string> = {
      "package.json": JSON.stringify({ dependencies: { "mail-kit": "^0.1.2" } }),
    };
    for (let i = 0; i < sources - 1; i += 1) files[`src/f${String(i).padStart(4, "0")}.ts`] = "";
    files["src/zlast.ts"] = 'renderMail(t, { subject: "Last file" });';
    await makeRepo(join(root, "big"), files);
  }

  it("F10 edge: stops at 5,000 files per repository with a warning", async () => {
    const root = await mkdtemp(join(tmpdir(), "mail-kit-scan-cap-"));
    try {
      await bigRepo(root, 5001);
      const result = await scan([root], ctx);
      expect(result.consumers[0]?.tag).toBeNull();
      expect(result.codeMails).toEqual([]);
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]?.message).toMatch(/5000 files/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 30_000);

  it("F10 edge: exactly 5,000 files are all read, with no warning", async () => {
    const root = await mkdtemp(join(tmpdir(), "mail-kit-scan-cap-"));
    try {
      await bigRepo(root, 5000);
      const result = await scan([root], ctx);
      expect(result.warnings).toEqual([]);
      expect(result.codeMails.map((m) => m.subject)).toEqual(["Last file"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 30_000);

  it("never reads a tracked path whose real path leaves the repository", async () => {
    const root = await mkdtemp(join(tmpdir(), "mail-kit-scan-link-"));
    try {
      const outside = join(root, "outside");
      await mkdir(outside, { recursive: true });
      await writeFile(join(outside, "leak.ts"), 'renderMail(t, { subject: "Leaked" });');
      await writeFile(
        join(outside, "package.json"),
        JSON.stringify({ dependencies: { resend: "4.0.0" } }),
      );
      const repo = join(root, "repo");
      await makeRepo(repo, {
        "package.json": JSON.stringify({ dependencies: { "mail-kit": "github:x/mail-kit#v1" } }),
        "src/inside.ts": 'renderMail(t, { subject: "Inside" });',
      });
      await symlink(join(outside, "leak.ts"), join(repo, "linked.ts"));
      await git(repo, ["add", "linked.ts"]);
      await rm(join(repo, "src"), { recursive: true });
      await symlink(outside, join(repo, "src"));
      const result = await scan([repo], ctx);
      expect(result.consumers).toHaveLength(1);
      expect(result.codeMails).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
