import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { templatesData } from "../../studio/routes/templates.ts";
import { scan } from "../../studio/scan.ts";
import type { ScanResult, TemplatesData } from "../../studio/types.ts";
import {
  git,
  type RawRequest,
  type RawResponse,
  send as sendRaw,
  startTestStudio,
  type TestStudio,
} from "./helpers.ts";

/** Node's client sends a DELETE body with neither length nor chunks; give it its length. */
function send(port: number, raw: RawRequest): Promise<RawResponse> {
  if (raw.body === undefined) return sendRaw(port, raw);
  const body = typeof raw.body === "string" ? raw.body : JSON.stringify(raw.body);
  const headers = { "content-length": String(Buffer.byteLength(body)), ...raw.headers };
  return sendRaw(port, { ...raw, body, headers });
}

// T17b (readJsonBody), T18 (checkTemplate, constantName, buildTemplates) and T19 (scan) are
// built in parallel: the real functions run once they exist; until then (a "not
// implemented" error) the smallest stand-in runs.
vi.mock("../../studio/guard.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../studio/guard.ts")>();
  const { StudioError } = await import("../../studio/types.ts");
  return {
    ...real,
    readJsonBody: async (request: import("node:http").IncomingMessage, limit?: number) => {
      try {
        return await real.readJsonBody(request, limit);
      } catch (error) {
        if (!(error instanceof StudioError) || error.status !== 501) throw error;
        const chunks: Buffer[] = [];
        for await (const chunk of request) chunks.push(chunk as Buffer);
        try {
          return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
        } catch {
          throw new StudioError(400, "invalid_json", "The body is not JSON.");
        }
      }
    },
  };
});

vi.mock("../../scripts/template-check.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../scripts/template-check.ts")>();
  const notYet = (error: unknown): boolean =>
    error instanceof Error && error.message.includes("not implemented yet");
  const fields = new Set([
    "id",
    "project",
    "name",
    "description",
    "theme",
    "lang",
    "variables",
    "subject",
    "preheader",
    "footerReason",
    "blocks",
  ]);
  const standIn = (json: unknown, path: string) => {
    const errors: { path: string; field: string; message: string }[] = [];
    const add = (field: string, message: string): void => {
      errors.push({ path, field, message });
    };
    if (typeof json !== "object" || json === null || Array.isArray(json)) {
      add("", "A template is a JSON object.");
      return { errors };
    }
    const fieldsOf = json as Record<string, unknown>;
    for (const key of Object.keys(fieldsOf)) if (!fields.has(key)) add(key, "Unknown field.");
    const [, folder, file] = path.split("/");
    if (fieldsOf.id !== file?.replace(/\.json$/, "")) add("id", "Differs from the file name.");
    if (fieldsOf.project !== folder) add("project", "Differs from the folder name.");
    if (fieldsOf.theme !== "majordome" && fieldsOf.theme !== "dream-studio") {
      add("theme", "Not a built-in theme.");
    }
    if (typeof fieldsOf.name !== "string" || fieldsOf.name === "") add("name", "Required.");
    if (typeof fieldsOf.subject !== "string") add("subject", "Required.");
    if (!Array.isArray(fieldsOf.variables)) add("variables", "Required.");
    if (!Array.isArray(fieldsOf.blocks) || fieldsOf.blocks.length === 0) add("blocks", "Required.");
    return errors.length > 0
      ? { errors }
      : { template: json as import("../../src/types.ts").Template, errors };
  };
  return {
    ...real,
    checkTemplate: (json: unknown, path: string) => {
      try {
        return real.checkTemplate(json, path);
      } catch (error) {
        if (notYet(error)) return standIn(json, path);
        throw error;
      }
    },
    constantName: (id: string) => {
      try {
        return real.constantName(id);
      } catch (error) {
        if (notYet(error)) return id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
        throw error;
      }
    },
  };
});

vi.mock("../../scripts/build-templates.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../scripts/build-templates.ts")>();
  return {
    ...real,
    buildTemplates: async (options: import("../../scripts/build-templates.ts").BuildOptions) => {
      try {
        return await real.buildTemplates(options);
      } catch (error) {
        if (error instanceof Error && error.message.includes("not implemented yet")) {
          return { errors: [], modules: [] };
        }
        throw error;
      }
    },
  };
});

vi.mock("../../studio/scan.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../studio/scan.ts")>();
  return {
    ...real,
    scan: vi.fn(
      async (roots: readonly string[], ctx: import("../../studio/types.ts").ScanContext) => {
        try {
          return await real.scan(roots, ctx);
        } catch (error) {
          if (!(error instanceof Error && error.message.includes("not implemented yet"))) {
            throw error;
          }
          return {
            scannedAt: ctx.now().toISOString(),
            roots: roots.map((path) => ({ path, found: false })),
            consumers: [],
            codeMails: [],
            otherSenders: [],
            warnings: [],
          };
        }
      },
    ),
  };
});

function template(id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    project: "acme",
    name: "Welcome",
    theme: "dream-studio",
    lang: "en",
    variables: [{ name: "url", sample: "https://app.example.com/l/EXAMPLE-TOKEN-1234" }],
    subject: "Welcome to Acme",
    blocks: [
      { type: "paragraph", content: "Your account is ready." },
      { type: "button", label: "Open Acme", url: "{{url}}" },
    ],
    ...overrides,
  };
}

const fileText = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const sha256 = (bytes: Buffer | string): string => createHash("sha256").update(bytes).digest("hex");

const usedScan: ScanResult = {
  scannedAt: "2026-12-01T09:30:00.000Z",
  roots: [{ path: "/projects", found: true }],
  consumers: [
    {
      name: "shop",
      path: "/projects/shop",
      packageJson: "package.json",
      version: "github:example/mail-kit#v0.2.0",
      tag: "v0.2.0",
      imports: [
        { project: "acme", names: ["welcomeMail"], file: "src/mail.ts", line: 3 },
        { project: "beta", names: ["welcomeMail"], file: "src/mail.ts", line: 4 },
      ],
    },
    {
      name: "admin",
      path: "/projects/admin",
      packageJson: "app/package.json",
      version: "github:example/mail-kit#v0.2.0",
      tag: "v0.2.0",
      imports: [{ project: "acme", names: ["welcomeMail", "unknownMail"], file: "a.ts", line: 1 }],
    },
  ],
  codeMails: [{ repository: "admin", file: "src/old.ts", line: 12, subject: "Hello" }],
  otherSenders: [{ name: "legacy", path: "/projects/legacy", dependencies: ["resend"] }],
  warnings: [],
};

let studio: TestStudio;
let welcomeBytes: Buffer;
const welcomeFile = (): string => join(studio.repository.root, "templates/acme/welcome-mail.json");

beforeEach(async () => {
  vi.mocked(scan).mockClear();
  studio = await startTestStudio({
    files: {
      "templates/acme/welcome-mail.json": fileText(template("welcome-mail")),
      "templates/acme/reset-password.json": fileText(
        template("reset-password", { name: "Reset", variables: [], blocks: [{ type: "divider" }] }),
      ),
      "templates/beta/other.json": fileText(template("other", { project: "beta", name: "Other" })),
      "outside.json": fileText(template("outside")),
    },
  });
  welcomeBytes = await readFile(welcomeFile());
});

afterEach(async () => {
  await studio.close();
});

function project(data: TemplatesData, id: string) {
  return data.projects.find((entry) => entry.id === id);
}

describe("GET /api/templates and POST /api/scan", () => {
  it("lists the store grouped by project with changed and used by, scanning lazily once", async () => {
    vi.mocked(scan).mockResolvedValueOnce(usedScan);
    await writeFile(
      join(studio.repository.root, "templates/acme/reset-password.json"),
      fileText(
        template("reset-password", {
          name: "Reset changed",
          variables: [],
          blocks: [{ type: "divider" }],
        }),
      ),
    );
    const [first, second] = await Promise.all([
      send(studio.port, { path: "/api/templates" }),
      send(studio.port, { path: "/api/templates" }),
    ]);
    expect(first.status).toBe(200);
    expect(first.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(second.json()).toEqual(first.json());
    expect(vi.mocked(scan)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(scan)).toHaveBeenCalledWith(studio.studio.ctx.scanRoots, studio.studio.ctx);
    const data = first.json() as TemplatesData;
    expect(project(data, "acme")).toEqual({
      id: "acme",
      templates: [
        {
          id: "reset-password",
          name: "Reset changed",
          theme: "dream-studio",
          lang: "en",
          variables: 0,
          changed: true,
          usedBy: [],
        },
        {
          id: "welcome-mail",
          name: "Welcome",
          theme: "dream-studio",
          lang: "en",
          variables: 1,
          changed: false,
          usedBy: ["admin", "shop"],
        },
      ],
    });
    expect(project(data, "beta")?.templates.map((row) => row.usedBy)).toEqual([[]]);
    const ids = data.projects.map((entry) => entry.id);
    expect(ids).toEqual([...ids].sort());
    expect(data.codeMails).toEqual(usedScan.codeMails);
    expect(data.otherSenders).toEqual(usedScan.otherSenders);
    expect(data.roots).toEqual(usedScan.roots);
    expect(data.warnings).toEqual([]);
    expect(data.scannedAt).toBe(usedScan.scannedAt);

    await send(studio.port, { path: "/api/templates" });
    expect(vi.mocked(scan)).toHaveBeenCalledTimes(1);
    expect(studio.studio.ctx.usage.last).toEqual(usedScan);
    expect(studio.studio.ctx.usage.running).toBeNull();
  });

  it("POST /api/scan runs a new scan and answers the same shape", async () => {
    await send(studio.port, { path: "/api/templates" });
    expect(vi.mocked(scan)).toHaveBeenCalledTimes(1);
    vi.mocked(scan).mockResolvedValueOnce(usedScan);
    const rescan = await send(studio.port, { method: "POST", path: "/api/scan", body: {} });
    expect(rescan.status).toBe(200);
    expect(vi.mocked(scan)).toHaveBeenCalledTimes(2);
    const data = rescan.json() as TemplatesData;
    expect(
      project(data, "acme")?.templates.find((row) => row.id === "welcome-mail")?.usedBy,
    ).toEqual(["admin", "shop"]);
    expect(await templatesData(studio.studio.ctx)).toEqual(data);
    expect(vi.mocked(scan)).toHaveBeenCalledTimes(2);
  });

  it("reports the scan roots not found before any use, with scannedAt from the clock", async () => {
    const data = (await send(studio.port, { path: "/api/templates" })).json() as TemplatesData;
    expect(data.roots).toEqual([{ path: studio.studio.ctx.scanRoots[0], found: false }]);
    expect(data.scannedAt).toBe("2026-12-01T09:30:00.000Z");
  });
});

describe("GET and PUT /api/templates/:project/:id", () => {
  it("answers one template with the SHA-256 of its file, and 404 for a missing one", async () => {
    const response = await send(studio.port, { path: "/api/templates/acme/welcome-mail" });
    expect(response.status).toBe(200);
    expect(response.json()).toEqual({
      template: template("welcome-mail"),
      hash: sha256(welcomeBytes),
    });
    const missing = await send(studio.port, { path: "/api/templates/acme/nothing-here" });
    expect(missing.status).toBe(404);
    expect((missing.json() as { error: { code: string } }).error.code).toBe("not_found");
  });

  it("F11.5: saves with the loaded hash, answers the new hash, and the row shows changed", async () => {
    const response = await send(studio.port, {
      method: "PUT",
      path: "/api/templates/acme/welcome-mail",
      body: {
        template: template("welcome-mail", { name: "Welcome back" }),
        hash: sha256(welcomeBytes),
      },
    });
    expect(response.status).toBe(200);
    const written = await readFile(welcomeFile());
    expect(response.json()).toEqual({ hash: sha256(written) });
    expect(written.toString("utf8")).toBe(
      fileText(template("welcome-mail", { name: "Welcome back" })),
    );
    const data = (await send(studio.port, { path: "/api/templates" })).json() as TemplatesData;
    const row = project(data, "acme")?.templates.find((entry) => entry.id === "welcome-mail");
    expect(row).toMatchObject({ name: "Welcome back", changed: true });
  });

  it("F11.5: creates a new template without a hash, in a new project folder", async () => {
    const created = template("first-mail", { project: "gamma" });
    const response = await send(studio.port, {
      method: "PUT",
      path: "/api/templates/gamma/first-mail",
      body: { template: created },
    });
    expect(response.status).toBe(200);
    const path = join(studio.repository.root, "templates/gamma/first-mail.json");
    expect(await readFile(path, "utf8")).toBe(fileText(created));
    const again = await send(studio.port, {
      method: "PUT",
      path: "/api/templates/gamma/first-mail",
      body: { template: created },
    });
    expect(again.status).toBe(409);
  });

  it("F11.5: answers 409 on a stale hash and leaves the file as it was", async () => {
    const response = await send(studio.port, {
      method: "PUT",
      path: "/api/templates/acme/welcome-mail",
      body: { template: template("welcome-mail", { name: "Late" }), hash: sha256("older bytes") },
    });
    expect(response.status).toBe(409);
    expect((response.json() as { error: { code: string } }).error.code).toBe("conflict");
    expect(await readFile(welcomeFile())).toEqual(welcomeBytes);
  });

  it("F11.5: answers 422 with the errors for an invalid template, 400 for a malformed body", async () => {
    const invalid = await send(studio.port, {
      method: "PUT",
      path: "/api/templates/acme/welcome-mail",
      body: {
        template: template("welcome-mail", { theme: "unknown" }),
        hash: sha256(welcomeBytes),
      },
    });
    expect(invalid.status).toBe(422);
    const body = invalid.json() as { error: { code: string; errors: { field: string }[] } };
    expect(body.error.code).toBe("invalid_template");
    expect(body.error.errors.map((entry) => entry.field)).toContain("theme");
    for (const payload of [[], "text", { template: template("welcome-mail"), hash: "ABC" }]) {
      const malformed = await send(studio.port, {
        method: "PUT",
        path: "/api/templates/acme/welcome-mail",
        body: JSON.stringify(payload),
      });
      expect(malformed.status, JSON.stringify(payload)).toBe(400);
    }
    expect(await readFile(welcomeFile())).toEqual(welcomeBytes);
  });
});

describe("DELETE /api/templates/:project/:id", () => {
  it("F11.7: refuses to delete a template a project uses, naming the projects", async () => {
    vi.mocked(scan).mockResolvedValueOnce(usedScan);
    const response = await send(studio.port, {
      method: "DELETE",
      path: "/api/templates/acme/welcome-mail",
      body: { hash: sha256(welcomeBytes), confirm: "welcome-mail" },
    });
    expect(response.status).toBe(409);
    const body = response.json() as { error: { code: string; message: string; usedBy: string[] } };
    expect(body.error.code).toBe("in_use");
    expect(body.error.usedBy).toEqual(["admin", "shop"]);
    expect(body.error.message).toContain("admin, shop");
    expect(await readFile(welcomeFile())).toEqual(welcomeBytes);
  });

  it("F11.7: deletes an unused template after its id is typed, and refuses a wrong confirmation", async () => {
    vi.mocked(scan).mockResolvedValueOnce(usedScan);
    const resetFile = join(studio.repository.root, "templates/acme/reset-password.json");
    const hash = sha256(await readFile(resetFile));
    const unconfirmed = await send(studio.port, {
      method: "DELETE",
      path: "/api/templates/acme/reset-password",
      body: { hash, confirm: "welcome-mail" },
    });
    expect(unconfirmed.status).toBe(400);
    expect((unconfirmed.json() as { error: { field: string } }).error.field).toBe("confirm");
    const stale = await send(studio.port, {
      method: "DELETE",
      path: "/api/templates/acme/reset-password",
      body: { hash: sha256("older"), confirm: "reset-password" },
    });
    expect(stale.status).toBe(409);
    const deleted = await send(studio.port, {
      method: "DELETE",
      path: "/api/templates/acme/reset-password",
      body: { hash, confirm: "reset-password" },
    });
    expect(deleted.status).toBe(204);
    expect(deleted.body).toBe("");
    await expect(readFile(resetFile)).rejects.toThrow();
    const data = (await send(studio.port, { path: "/api/templates" })).json() as TemplatesData;
    expect(project(data, "acme")?.templates.map((row) => row.id)).toEqual(["welcome-mail"]);
  });
});

describe("path rules of section 8 over HTTP", () => {
  const refused = [
    "/api/templates/..%2F..%2Fpackage/json",
    "/api/templates/acme/..%2F..%2F..%2Foutside",
    "/api/templates/acme/%2e%2e%2foutside",
    "/api/templates/%252e%252e/welcome-mail",
    "/api/templates/acme%2Fsub/welcome-mail",
    "/api/templates/acme%5C..%5C..%5Coutside/welcome-mail",
    "/api/templates/acme/..%5Coutside",
    "/api/templates/%2Fetc/passwd",
    "/api/templates/acme/%2Ftmp%2Foutside",
    "/api/templates/C%3A%5Ctemp/welcome-mail",
    "/api/templates/acme/welcome-mail.json",
    "/api/templates/ACME/welcome-mail",
  ];
  // The URL parser folds `..` and `%2e%2e` segments before routing: no template route matches.
  const folded = ["/api/templates/%2e%2e/welcome-mail", "/api/templates/acme/../../outside"];

  it("F11.5, F11.7: refuses traversal attempts with 400 invalid_path and touches no file", async () => {
    for (const path of refused) {
      for (const method of ["GET", "PUT", "DELETE"] as const) {
        const response = await send(studio.port, {
          method,
          path,
          ...(method === "GET"
            ? {}
            : {
                body: {
                  template: template("outside"),
                  hash: sha256(welcomeBytes),
                  confirm: "outside",
                },
              }),
        });
        expect(response.status, `${method} ${path}`).toBe(400);
        expect(
          (response.json() as { error: { code: string } }).error.code,
          `${method} ${path}`,
        ).toBe("invalid_path");
      }
    }
    for (const path of folded) {
      const response = await send(studio.port, { method: "DELETE", path, body: {} });
      expect(response.status, path).toBe(404);
    }
    expect(
      vi.mocked(scan),
      "a refused delete never reaches the usage check",
    ).not.toHaveBeenCalled();
    expect(
      await git(studio.repository.root, ["status", "--porcelain", "--untracked-files=all"]),
    ).toBe("");
  });
});
