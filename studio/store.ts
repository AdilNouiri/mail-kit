import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { buildTemplates } from "../scripts/build-templates.ts";
import { checkTemplate, type TemplateCheckError } from "../scripts/template-check.ts";
import type { Template } from "../src/types.ts";
import { type StoreContext, type StoredTemplate, StudioError } from "./types.ts";

// Every function checks `project` and `id` against section 4.5's patterns before it builds
// a path, then that the resolved path stays inside `<root>/templates/` (section 8), and
// throws `StudioError` for a refusal: 400 `invalid_path`, 404 `not_found`, 409 `conflict`,
// 422 `invalid_template` with `details.errors` (the `TemplateCheckError` list).

const run = promisify(execFile);

const namePattern = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

function checkName(field: "project" | "id", value: unknown, max: number): string {
  if (
    typeof value !== "string" ||
    value.length < 2 ||
    value.length > max ||
    !namePattern.test(value)
  ) {
    throw new StudioError(
      400,
      "invalid_path",
      `The ${field} must be 2 to ${max} characters of lowercase letters, digits and single hyphens.`,
      { field },
    );
  }
  return value;
}

/**
 * `templates/<project>/<id>.json` after checking both names against section 4.5's patterns;
 * pure, so a route refuses a bad name before any file access.
 */
export function templatePath(project: string, id: string): string {
  return `templates/${checkName("project", project, 40)}/${checkName("id", id, 60)}.json`;
}

interface Located {
  readonly path: string;
  readonly templatesDir: string;
  readonly projectDir: string;
  readonly file: string;
}

function locate(ctx: StoreContext, project: string, id: string): Located {
  const path = templatePath(project, id);
  const templatesDir = resolve(ctx.root, "templates");
  const file = resolve(ctx.root, path);
  const inside = relative(templatesDir, file);
  if (inside === "" || inside.startsWith("..") || isAbsolute(inside) || !inside.includes(sep)) {
    throw new StudioError(400, "invalid_path", "The template path leaves templates/.");
  }
  return { path, templatesDir, projectDir: resolve(templatesDir, project), file };
}

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

/** A symbolic link anywhere below `templates/` could point the write outside it. */
async function refuseLinks(located: Located): Promise<void> {
  for (const [path, kind] of [
    [located.templatesDir, "directory"],
    [located.projectDir, "directory"],
    [located.file, "file"],
  ] as const) {
    let entry: Awaited<ReturnType<typeof lstat>>;
    try {
      entry = await lstat(path);
    } catch (error) {
      if (isMissing(error)) return;
      throw error;
    }
    const ok = kind === "directory" ? entry.isDirectory() : entry.isFile();
    if (!ok) {
      throw new StudioError(400, "invalid_path", `${located.path} is not a plain ${kind} path.`);
    }
  }
}

async function readBytes(file: string): Promise<Buffer | null> {
  try {
    return await readFile(file);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

function sha256(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function invalidFile(path: string, errors: readonly TemplateCheckError[]): StudioError {
  return new StudioError(500, "invalid_template", `${path} is not a valid template.`, {
    details: { errors },
  });
}

function parseStored(path: string, bytes: Buffer): Template {
  let json: unknown;
  try {
    json = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw invalidFile(path, [{ path, field: "json", message: "The file is not valid JSON." }]);
  }
  const result = checkTemplate(json, path);
  if (result.errors.length > 0 || result.template === undefined) {
    throw invalidFile(path, result.errors);
  }
  return result.template;
}

/**
 * Every `templates/<project>/<id>.json`, sorted by project then id. A file that fails
 * `checkTemplate` throws a 500 `invalid_template` naming it. A linked `templates/` throws
 * 400 `invalid_path`; a linked project folder or file is skipped (a `Dirent` is not followed).
 */
export async function listTemplates(ctx: StoreContext): Promise<StoredTemplate[]> {
  const templatesDir = resolve(ctx.root, "templates");
  let projects: string[];
  try {
    if (!(await lstat(templatesDir)).isDirectory()) {
      throw new StudioError(400, "invalid_path", "templates/ is not a plain directory path.");
    }
    projects = (await readdir(templatesDir, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
  const stored: StoredTemplate[] = [];
  for (const project of projects) {
    const files = (await readdir(join(templatesDir, project), { withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => entry.name)
      .sort();
    for (const name of files) {
      const path = `templates/${project}/${name}`;
      const bytes = await readFile(join(templatesDir, project, name));
      const template = parseStored(path, bytes);
      stored.push({ project, id: template.id, path, template, hash: sha256(bytes) });
    }
  }
  return stored.sort((a, b) =>
    a.project === b.project ? compare(a.id, b.id) : compare(a.project, b.project),
  );
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** One template with the SHA-256 of its bytes; 404 when the file does not exist. */
export async function readTemplate(
  ctx: StoreContext,
  project: string,
  id: string,
): Promise<StoredTemplate> {
  const located = locate(ctx, project, id);
  await refuseLinks(located);
  const bytes = await readBytes(located.file);
  if (bytes === null) {
    throw new StudioError(404, "not_found", `There is no template ${project}/${id}.`);
  }
  const template = parseStored(located.path, bytes);
  return { project, id, path: located.path, template, hash: sha256(bytes) };
}

const variableKeys = ["name", "description", "sample"] as const;
const templateKeys = [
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
] as const;
const blockKeys: Readonly<Record<string, readonly string[]>> = {
  heading: ["type", "text"],
  paragraph: ["type", "content"],
  button: ["type", "label", "url", "fallback"],
  link: ["type", "lead", "url"],
  code: ["type", "code", "group"],
  note: ["type", "content"],
  divider: ["type"],
};

/** `keys` first in their order, then any other key in its own order: nothing is dropped. */
function ordered(value: object, keys: readonly string[]): Record<string, unknown> {
  const source = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of keys) if (Object.hasOwn(source, key)) out[key] = source[key];
  for (const key of Object.keys(source)) if (!Object.hasOwn(out, key)) out[key] = source[key];
  return out;
}

/** 2-space JSON, section 4.5's key order, a final newline (F11.5). */
export function serializeTemplate(template: Template): string {
  const top = ordered(template, templateKeys);
  top.variables = template.variables.map((variable) => ordered(variable, variableKeys));
  top.blocks = template.blocks.map((block) =>
    ordered(block, [...(blockKeys[block.type] ?? ["type"]), "when"]),
  );
  return `${JSON.stringify(top, null, 2)}\n`;
}

/** One write or delete at a time per registry, so a hash check and its write never interleave. */
const queues = new Map<string, Promise<unknown>>();

function serialized<T>(root: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(root) ?? Promise.resolve();
  const next = previous.then(task, task);
  const settled = next.then(
    () => undefined,
    () => undefined,
  );
  queues.set(root, settled);
  void settled.then(() => {
    if (queues.get(root) === settled) queues.delete(root);
  });
  return next;
}

async function atomicWrite(located: Located, text: string | Buffer): Promise<void> {
  await mkdir(located.projectDir, { recursive: true });
  await refuseLinks(located);
  const partial = join(located.projectDir, `.${randomUUID()}.tmp`);
  try {
    await writeFile(partial, text, { flag: "wx" });
    await rename(partial, located.file);
  } catch (error) {
    await unlink(partial).catch(() => undefined);
    throw error;
  }
}

async function restore(located: Located, previous: Buffer | null): Promise<void> {
  if (previous === null) await unlink(located.file).catch(() => undefined);
  else await atomicWrite(located, previous);
}

/**
 * Rebuilds the project's module; on a build error or a crash, puts the previous file back
 * and rebuilds again, so the registry and its module never disagree.
 */
async function rebuild(
  ctx: StoreContext,
  located: Located,
  project: string,
  previous: Buffer | null,
): Promise<void> {
  let errors: readonly TemplateCheckError[];
  try {
    errors = (await buildTemplates({ root: ctx.root, project, verify: false })).errors;
  } catch (error) {
    await restore(located, previous);
    await buildTemplates({ root: ctx.root, project, verify: false }).catch(() => undefined);
    throw error;
  }
  if (errors.length === 0) return;
  await restore(located, previous);
  await buildTemplates({ root: ctx.root, project, verify: false });
  throw new StudioError(422, "invalid_template", `The ${project} module cannot be built.`, {
    details: { errors },
  });
}

function staleHash(path: string): StudioError {
  return new StudioError(
    409,
    "conflict",
    `${path} changed on disk since it was loaded; reload it before saving.`,
  );
}

/**
 * Checks `json` with `checkTemplate` (422), compares `hash` with the file on disk (409; an
 * absent `hash` means a new file, 409 when it exists), writes 2-space JSON with section
 * 4.5's key order and a final newline, then rebuilds that project's module with
 * `buildTemplates`. Returns the new file's hash.
 */
export async function writeTemplate(
  ctx: StoreContext,
  project: string,
  id: string,
  json: unknown,
  hash: string | undefined,
): Promise<{ hash: string }> {
  const located = locate(ctx, project, id);
  const checked = checkTemplate(json, located.path);
  if (checked.errors.length > 0 || checked.template === undefined) {
    const first = checked.errors[0];
    throw new StudioError(422, "invalid_template", `${located.path} is not a valid template.`, {
      ...(first === undefined ? {} : { field: first.field }),
      details: { errors: checked.errors },
    });
  }
  const text = serializeTemplate(checked.template);
  return serialized(ctx.root, async () => {
    await refuseLinks(located);
    const previous = await readBytes(located.file);
    if (hash === undefined && previous !== null) {
      throw new StudioError(409, "conflict", `${located.path} already exists.`);
    }
    if (hash !== undefined && (previous === null || sha256(previous) !== hash)) {
      throw staleHash(located.path);
    }
    await atomicWrite(located, text);
    await rebuild(ctx, located, project, previous);
    return { hash: sha256(text) };
  });
}

/**
 * Deletes the file when `hash` matches (409 otherwise) and rebuilds the project's module.
 * Whether a consumer uses it (F11.7) is the route's check, from the last scan.
 */
export async function deleteTemplate(
  ctx: StoreContext,
  project: string,
  id: string,
  hash: string,
): Promise<void> {
  const located = locate(ctx, project, id);
  return serialized(ctx.root, async () => {
    await refuseLinks(located);
    const previous = await readBytes(located.file);
    if (previous === null) {
      throw new StudioError(404, "not_found", `There is no template ${project}/${id}.`);
    }
    if (sha256(previous) !== hash) throw staleHash(located.path);
    await unlink(located.file);
    await rebuild(ctx, located, project, previous);
  });
}

function splitNul(output: string): string[] {
  return output.split("\0").filter((path) => path !== "");
}

type GitOptions = { cwd: string; env: StoreContext["env"]; maxBuffer: number };

/** False in a repository without a commit; `rev-parse --verify --quiet` exits 1 only then. */
async function hasHead(ctx: StoreContext, options: GitOptions): Promise<boolean> {
  try {
    await run(ctx.git, ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"], options);
    return true;
  } catch (error) {
    if ((error as { code?: unknown }).code === 1) return false;
    throw error;
  }
}

/**
 * The files under `templates/` and `src/templates/` that differ from `HEAD`: modified,
 * added, deleted or untracked, relative to the root, sorted. Without a commit, every file
 * there counts as changed. `GET /api/ship` and the "changed" badge (F10.2) both read it.
 */
export async function changedFiles(ctx: StoreContext): Promise<string[]> {
  const options: GitOptions = { cwd: ctx.root, env: ctx.env, maxBuffer: 16 * 1024 * 1024 };
  const scope = ["--", "templates", "src/templates"];
  const listed = (await hasHead(ctx, options))
    ? ["diff", "--name-only", "--no-renames", "--relative", "-z", "HEAD", ...scope]
    : ["ls-files", "--cached", "-z", ...scope];
  const [tracked, untracked] = await Promise.all([
    run(ctx.git, listed, options),
    run(ctx.git, ["ls-files", "--others", "--exclude-standard", "-z", ...scope], options),
  ]);
  const files = new Set([...splitNul(tracked.stdout), ...splitNul(untracked.stdout)]);
  return [...files].sort(compare);
}
