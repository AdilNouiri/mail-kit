import { createHash } from "node:crypto";
import * as fs from "node:fs/promises";
import { mkdtemp, readFile, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildTemplates } from "../../scripts/build-templates.ts";
import {
  changedFiles,
  deleteTemplate,
  listTemplates,
  readTemplate,
  serializeTemplate,
  templatePath,
  writeTemplate,
} from "../../studio/store.ts";
import { type StoreContext, StudioError } from "../../studio/types.ts";
import { makeRepository, type TempRepository, testEnv } from "./helpers.ts";

// Every fs call goes through a spy, so a refused path proves it touched no file.
vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  const spied: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(real)) {
    spied[name] =
      typeof value === "function" ? vi.fn((...args: unknown[]) => value(...args)) : value;
  }
  return { ...spied, default: spied };
});

// T18 builds checkTemplate, constantName and buildTemplates in parallel: the real ones run
// once they exist; until then (a "not implemented yet" error) the smallest stand-in runs.
vi.mock("../../scripts/template-check.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../scripts/template-check.ts")>();
  const pending = (error: unknown): boolean =>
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
    checkTemplate: vi.fn((json: unknown, path: string) => {
      try {
        return real.checkTemplate(json, path);
      } catch (error) {
        if (pending(error)) return standIn(json, path);
        throw error;
      }
    }),
    constantName: vi.fn((id: string) => {
      try {
        return real.constantName(id);
      } catch (error) {
        if (pending(error)) return id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
        throw error;
      }
    }),
  };
});

vi.mock("../../scripts/build-templates.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../scripts/build-templates.ts")>();
  return {
    ...real,
    buildTemplates: vi.fn(
      async (options: import("../../scripts/build-templates.ts").BuildOptions) => {
        try {
          return await real.buildTemplates(options);
        } catch (error) {
          if (error instanceof Error && error.message.includes("not implemented yet")) {
            return { errors: [], modules: [] };
          }
          throw error;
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

async function refusal(promise: Promise<unknown>): Promise<StudioError> {
  const error = await promise.then(
    () => {
      throw new Error("expected a refusal");
    },
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(StudioError);
  return error as StudioError;
}

let repository: TempRepository;
let ctx: StoreContext;
let welcomeBytes: Buffer;

/** The changed JSON files only: once T18 builds for real, a rebuild also adds the module. */
async function changedTemplateFiles(): Promise<string[]> {
  return (await changedFiles(ctx)).filter((path) => path.startsWith("templates/"));
}

beforeEach(async () => {
  repository = await makeRepository({
    "templates/acme/welcome-mail.json": fileText(template("welcome-mail")),
    "templates/acme/reset-password.json": fileText(template("reset-password", { name: "Reset" })),
    "templates/beta/hello.json": fileText(template("hello", { project: "beta", name: "Hello" })),
    "outside.json": fileText(template("outside")),
  });
  ctx = { root: repository.root, git: "git", env: testEnv() };
  welcomeBytes = await readFile(join(repository.root, "templates/acme/welcome-mail.json"));
  vi.mocked(buildTemplates).mockClear();
});

afterEach(async () => {
  await repository.cleanup();
});

describe("read and list", () => {
  it("lists every template sorted by project then id, with the SHA-256 of its bytes", async () => {
    const stored = (await listTemplates(ctx)).filter((entry) =>
      ["acme", "beta"].includes(entry.project),
    );
    expect(stored.map((entry) => entry.path)).toEqual([
      "templates/acme/reset-password.json",
      "templates/acme/welcome-mail.json",
      "templates/beta/hello.json",
    ]);
    const welcome = stored[1];
    expect(welcome?.hash).toBe(sha256(welcomeBytes));
    expect(welcome?.template.name).toBe("Welcome");
  });

  it("lists nothing for a registry without templates/", async () => {
    const empty = await mkdtemp(join(tmpdir(), "mail-kit-store-"));
    try {
      expect(await listTemplates({ ...ctx, root: empty })).toEqual([]);
    } finally {
      await rm(empty, { recursive: true, force: true });
    }
  });

  it("names an invalid file with a 500 invalid_template", async () => {
    await writeFile(join(repository.root, "templates/acme/broken.json"), "{ not json");
    const error = await refusal(listTemplates(ctx));
    expect(error.status).toBe(500);
    expect(error.code).toBe("invalid_template");
    expect(error.message).toContain("templates/acme/broken.json");
  });

  it("reads one template with its hash, and answers 404 for a missing one", async () => {
    const stored = await readTemplate(ctx, "acme", "welcome-mail");
    expect(stored.hash).toBe(sha256(welcomeBytes));
    expect(stored.path).toBe("templates/acme/welcome-mail.json");
    const missing = await refusal(readTemplate(ctx, "acme", "nothing-here"));
    expect(missing.status).toBe(404);
    expect(missing.code).toBe("not_found");
  });
});

describe("F11.5 save writes the file", () => {
  it("F11.5: writes 2-space JSON in section 4.5's key order with a final newline, then rebuilds the project", async () => {
    const shuffled = {
      blocks: [{ url: "{{url}}", label: "Open Acme", when: "url", type: "button" }],
      subject: "Hi {{url}}",
      variables: [{ sample: "https://app.example.com/x", name: "url", description: "Link" }],
      lang: "en",
      theme: "dream-studio",
      footerReason: "You signed up.",
      name: "Created",
      project: "acme",
      id: "new-mail",
      preheader: "Start here",
      description: "Sent after sign-up.",
    };
    const { hash } = await writeTemplate(ctx, "acme", "new-mail", shuffled, undefined);
    const written = await readFile(join(repository.root, "templates/acme/new-mail.json"), "utf8");
    expect(hash).toBe(sha256(written));
    expect(written.endsWith("}\n")).toBe(true);
    expect(written.startsWith('{\n  "id": "new-mail",\n  "project": "acme",')).toBe(true);
    expect(Object.keys(JSON.parse(written))).toEqual([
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
    expect(written).toContain(
      '"variables": [\n    {\n      "name": "url",\n      "description": "Link",\n      "sample"',
    );
    expect(Object.keys(JSON.parse(written).blocks[0])).toEqual(["type", "label", "url", "when"]);
    expect(vi.mocked(buildTemplates)).toHaveBeenCalledWith({
      root: repository.root,
      project: "acme",
      verify: false,
    });
    expect(await changedFiles(ctx)).toContain("templates/acme/new-mail.json");
  });

  it("F11.5: updates a file whose hash matches and returns the new hash", async () => {
    const updated = template("welcome-mail", { name: "Welcome back" });
    const { hash } = await writeTemplate(
      ctx,
      "acme",
      "welcome-mail",
      updated,
      sha256(welcomeBytes),
    );
    const written = await readFile(join(repository.root, "templates/acme/welcome-mail.json"));
    expect(written.toString("utf8")).toBe(serializeTemplate(updated as never));
    expect(hash).toBe(sha256(written));
  });

  it("F11.5: answers 409 on a stale hash, and on a new file whose id exists, writing nothing", async () => {
    const stale = await refusal(
      writeTemplate(ctx, "acme", "welcome-mail", template("welcome-mail"), "0".repeat(64)),
    );
    expect(stale.status).toBe(409);
    expect(stale.code).toBe("conflict");
    const exists = await refusal(
      writeTemplate(ctx, "acme", "welcome-mail", template("welcome-mail"), undefined),
    );
    expect(exists.status).toBe(409);
    const gone = await refusal(
      writeTemplate(ctx, "acme", "nothing-here", template("nothing-here"), sha256(welcomeBytes)),
    );
    expect(gone.status).toBe(409);
    expect(await readFile(join(repository.root, "templates/acme/welcome-mail.json"))).toEqual(
      welcomeBytes,
    );
    expect(vi.mocked(buildTemplates)).not.toHaveBeenCalled();
    expect(await changedFiles(ctx)).toEqual([]);
  });

  it("F11.5: lets one of two saves with the same hash win and refuses the other with 409", async () => {
    const hash = sha256(welcomeBytes);
    const results = await Promise.allSettled([
      writeTemplate(ctx, "acme", "welcome-mail", template("welcome-mail", { name: "One" }), hash),
      writeTemplate(ctx, "acme", "welcome-mail", template("welcome-mail", { name: "Two" }), hash),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    const rejected = results.find((result) => result.status === "rejected");
    expect((rejected as PromiseRejectedResult).reason.status).toBe(409);
  });

  it("F11.5: refuses an invalid template with 422 and its errors, before any write", async () => {
    const error = await refusal(
      writeTemplate(
        ctx,
        "acme",
        "welcome-mail",
        template("welcome-mail", { colour: "red", theme: "unknown" }),
        sha256(welcomeBytes),
      ),
    );
    expect(error.status).toBe(422);
    expect(error.code).toBe("invalid_template");
    const errors = error.details?.errors as { path: string; field: string }[];
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((entry) => entry.path === "templates/acme/welcome-mail.json")).toBe(true);
    expect(errors.map((entry) => entry.field)).toContain("theme");
    expect(vi.mocked(buildTemplates)).not.toHaveBeenCalled();
    expect(await changedFiles(ctx)).toEqual([]);
  });

  it("F11.5: refuses a template whose id or project differs from its path (422)", async () => {
    const error = await refusal(
      writeTemplate(ctx, "acme", "other-mail", template("welcome-mail"), undefined),
    );
    expect(error.status).toBe(422);
    expect(await changedFiles(ctx)).toEqual([]);
  });

  it("puts the previous file back when the module cannot be built", async () => {
    const buildError = {
      path: "templates/acme/welcome-mail.json",
      field: "id",
      message: "Its constant is repeated.",
    };
    vi.mocked(buildTemplates).mockResolvedValueOnce({ errors: [buildError], modules: [] });
    const updated = await refusal(
      writeTemplate(
        ctx,
        "acme",
        "welcome-mail",
        template("welcome-mail", { name: "X" }),
        sha256(welcomeBytes),
      ),
    );
    expect(updated.status).toBe(422);
    expect(updated.details?.errors).toEqual([buildError]);
    expect(await readFile(join(repository.root, "templates/acme/welcome-mail.json"))).toEqual(
      welcomeBytes,
    );
    vi.mocked(buildTemplates).mockResolvedValueOnce({ errors: [buildError], modules: [] });
    await refusal(writeTemplate(ctx, "acme", "new-mail", template("new-mail"), undefined));
    expect(await changedTemplateFiles()).toEqual([]);
  });
});

describe("path rules of section 8", () => {
  const attempts: readonly (readonly [string, string])[] = [
    ["..", "welcome-mail"],
    ["acme", ".."],
    ["../acme", "welcome-mail"],
    ["acme", "../../outside"],
    ["%2e%2e", "welcome-mail"],
    ["acme", "%2e%2e%2foutside"],
    ["acme/sub", "welcome-mail"],
    ["acme", "sub/welcome-mail"],
    ["acme\\sub", "welcome-mail"],
    ["acme", "..\\outside"],
    ["/etc", "passwd"],
    ["acme", "/tmp/outside"],
    ["C:\\temp", "welcome-mail"],
    ["acme", "welcome-mail.json"],
    ["Acme", "welcome-mail"],
    ["a", "welcome-mail"],
    ["acme", `a${"b".repeat(60)}`],
    ["acme", "welcome--mail"],
    ["", ""],
  ];

  it("F11.5: refuses traversal attempts with 400 invalid_path before any file access", async () => {
    const calls = (): number =>
      Object.values(fs).reduce(
        (total, value) =>
          total +
          (vi.isMockFunction(value)
            ? (value as { mock: { calls: unknown[] } }).mock.calls.length
            : 0),
        0,
      );
    vi.clearAllMocks();
    await readTemplate(ctx, "acme", "welcome-mail");
    expect(calls(), "the spies see a legitimate read").toBeGreaterThan(0);
    for (const [project, id] of attempts) {
      vi.clearAllMocks();
      const label = `${project} / ${id}`;
      for (const attempt of [
        readTemplate(ctx, project, id),
        writeTemplate(ctx, project, id, template(id, { project }), undefined),
        deleteTemplate(ctx, project, id, sha256(welcomeBytes)),
      ]) {
        const error = await refusal(attempt);
        expect(error.status, label).toBe(400);
        expect(error.code, label).toBe("invalid_path");
      }
      expect(() => templatePath(project, id), label).toThrow(StudioError);
      expect(calls(), label).toBe(0);
      expect(vi.mocked(buildTemplates), label).not.toHaveBeenCalled();
    }
    expect(await readFile(join(repository.root, "outside.json"), "utf8")).toBe(
      fileText(template("outside")),
    );
    expect(await changedFiles(ctx)).toEqual([]);
  });

  it("refuses a project folder that is a symbolic link out of templates/", async () => {
    const elsewhere = await mkdtemp(join(tmpdir(), "mail-kit-store-elsewhere-"));
    try {
      await symlink(elsewhere, join(repository.root, "templates/linked"));
      const error = await refusal(
        writeTemplate(
          ctx,
          "linked",
          "new-mail",
          template("new-mail", { project: "linked" }),
          undefined,
        ),
      );
      expect(error.status).toBe(400);
      expect(error.code).toBe("invalid_path");
      expect(await fs.readdir(elsewhere)).toEqual([]);
    } finally {
      await unlink(join(repository.root, "templates/linked"));
      await rm(elsewhere, { recursive: true, force: true });
    }
  });
});

describe("delete", () => {
  it("deletes a file whose hash matches, then rebuilds its project", async () => {
    await deleteTemplate(ctx, "acme", "welcome-mail", sha256(welcomeBytes));
    await expect(
      readFile(join(repository.root, "templates/acme/welcome-mail.json")),
    ).rejects.toThrow();
    expect(vi.mocked(buildTemplates)).toHaveBeenCalledWith({
      root: repository.root,
      project: "acme",
      verify: false,
    });
    expect(await changedTemplateFiles()).toEqual(["templates/acme/welcome-mail.json"]);
  });

  it("answers 409 on a stale hash and 404 on a missing file, deleting nothing", async () => {
    const stale = await refusal(deleteTemplate(ctx, "acme", "welcome-mail", "f".repeat(64)));
    expect(stale.status).toBe(409);
    const missing = await refusal(deleteTemplate(ctx, "acme", "nothing-here", "f".repeat(64)));
    expect(missing.status).toBe(404);
    expect(await changedFiles(ctx)).toEqual([]);
  });

  it("puts the file back when the module cannot be built without it", async () => {
    vi.mocked(buildTemplates).mockResolvedValueOnce({
      errors: [{ path: "templates/acme/reset-password.json", field: "id", message: "x" }],
      modules: [],
    });
    const error = await refusal(deleteTemplate(ctx, "acme", "welcome-mail", sha256(welcomeBytes)));
    expect(error.status).toBe(422);
    expect(await readFile(join(repository.root, "templates/acme/welcome-mail.json"))).toEqual(
      welcomeBytes,
    );
  });
});

describe("changed files", () => {
  it("lists modified, deleted and untracked files under templates/ and src/templates/, sorted", async () => {
    await writeFile(join(repository.root, "templates/acme/welcome-mail.json"), "{}\n");
    await unlink(join(repository.root, "templates/beta/hello.json"));
    await writeFile(join(repository.root, "templates/acme/zeta.json"), "{}\n");
    await writeFile(join(repository.root, "src/templates/acme.ts"), "export {};\n");
    await writeFile(join(repository.root, "outside.json"), "{}\n");
    expect(await changedFiles(ctx)).toEqual([
      "src/templates/acme.ts",
      "templates/acme/welcome-mail.json",
      "templates/acme/zeta.json",
      "templates/beta/hello.json",
    ]);
  });
});
