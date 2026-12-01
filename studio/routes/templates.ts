import { constantName } from "../../scripts/template-check.ts";
import { scan } from "../scan.ts";
import {
  changedFiles,
  deleteTemplate,
  listTemplates,
  readTemplate,
  templatePath,
  writeTemplate,
} from "../store.ts";
import {
  emptyResponse,
  jsonResponse,
  type ProjectRows,
  type Route,
  type ScanResult,
  type StudioContext,
  StudioError,
  type StudioRequest,
  type TemplateRow,
  type TemplatesData,
} from "../types.ts";

/** The last scan, or a new one when there is none or `rescan`; concurrent callers share one. */
function usage(ctx: StudioContext, rescan: boolean): Promise<ScanResult> {
  const state = ctx.usage;
  if (state.running !== null) return state.running;
  if (!rescan && state.last !== null) return Promise.resolve(state.last);
  const running = scan(ctx.scanRoots, ctx)
    .then((result) => {
      state.last = result;
      return result;
    })
    .finally(() => {
      if (state.running === running) state.running = null;
    });
  state.running = running;
  return running;
}

/** Consumer names per `<project>/<id>`, from the names each consumer imports. */
function usersOf(
  result: ScanResult,
  templates: readonly { readonly project: string; readonly id: string }[],
): Map<string, string[]> {
  const byConstant = new Map<string, string>();
  for (const { project, id } of templates) {
    byConstant.set(`${project}/${constantName(id)}`, `${project}/${id}`);
  }
  const users = new Map<string, Set<string>>();
  for (const consumer of result.consumers) {
    for (const imported of consumer.imports) {
      for (const name of imported.names) {
        const key = byConstant.get(`${imported.project}/${name}`);
        if (key === undefined) continue;
        const names = users.get(key) ?? new Set<string>();
        names.add(consumer.name);
        users.set(key, names);
      }
    }
  }
  return new Map([...users].map(([key, names]) => [key, [...names].sort()]));
}

/**
 * The data of `GET /api/templates`, `POST /api/scan` and T22's `GET /`: the store's
 * templates with "changed" and "used by", and the last scan. Runs the scan lazily on the
 * first call, or again with `rescan`, sharing one scan through `ctx.usage`.
 */
export async function templatesData(
  ctx: StudioContext,
  options?: { readonly rescan?: boolean },
): Promise<TemplatesData> {
  const [result, stored, changed] = await Promise.all([
    usage(ctx, options?.rescan === true),
    listTemplates(ctx),
    changedFiles(ctx),
  ]);
  const changedSet = new Set(changed);
  const users = usersOf(result, stored);
  const rows = new Map<string, TemplateRow[]>();
  for (const entry of stored) {
    const projectRows = rows.get(entry.project) ?? [];
    rows.set(entry.project, projectRows);
    projectRows.push({
      id: entry.id,
      name: entry.template.name,
      theme: entry.template.theme,
      lang: entry.template.lang,
      variables: entry.template.variables.length,
      changed: changedSet.has(entry.path),
      usedBy: users.get(`${entry.project}/${entry.id}`) ?? [],
    });
  }
  const projects: ProjectRows[] = [...rows].map(([id, templates]) => ({ id, templates }));
  return {
    projects,
    codeMails: result.codeMails,
    otherSenders: result.otherSenders,
    roots: result.roots,
    warnings: result.warnings,
    scannedAt: result.scannedAt,
  };
}

const hashPattern = /^[0-9a-f]{64}$/;

function invalidBody(message: string, field?: string): StudioError {
  return new StudioError(400, "invalid_body", message, field === undefined ? {} : { field });
}

async function bodyObject(request: StudioRequest): Promise<Record<string, unknown>> {
  const body = await request.json();
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw invalidBody("The body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

function hashField(body: Record<string, unknown>, required: boolean): string | undefined {
  const hash = body.hash;
  if (hash === undefined && !required) return undefined;
  if (typeof hash !== "string" || !hashPattern.test(hash)) {
    throw invalidBody("hash must be the SHA-256 of the file, in lowercase hex.", "hash");
  }
  return hash;
}

/** The checked `project` and `id` of the path, before anything reads a file. */
function target(request: StudioRequest): { project: string; id: string } {
  const project = request.params.project ?? "";
  const id = request.params.id ?? "";
  templatePath(project, id);
  return { project, id };
}

export const routes: Route[] = [
  {
    method: "GET",
    path: "/api/templates",
    handle: async (_request, ctx) => jsonResponse(200, await templatesData(ctx)),
  },
  {
    method: "POST",
    path: "/api/scan",
    handle: async (_request, ctx) => jsonResponse(200, await templatesData(ctx, { rescan: true })),
  },
  {
    method: "GET",
    path: "/api/templates/:project/:id",
    handle: async (request, ctx) => {
      const { project, id } = target(request);
      const { template, hash } = await readTemplate(ctx, project, id);
      return jsonResponse(200, { template, hash });
    },
  },
  {
    method: "PUT",
    path: "/api/templates/:project/:id",
    handle: async (request, ctx) => {
      const { project, id } = target(request);
      const body = await bodyObject(request);
      const hash = hashField(body, false);
      return jsonResponse(200, await writeTemplate(ctx, project, id, body.template, hash));
    },
  },
  {
    method: "DELETE",
    path: "/api/templates/:project/:id",
    handle: async (request, ctx) => {
      const { project, id } = target(request);
      const body = await bodyObject(request);
      const hash = hashField(body, true) as string;
      if (body.confirm !== id) {
        throw invalidBody(`Type the template's id (${id}) to delete it.`, "confirm");
      }
      const usedBy = usersOf(await usage(ctx, false), [{ project, id }]).get(`${project}/${id}`);
      if (usedBy !== undefined && usedBy.length > 0) {
        throw new StudioError(
          409,
          "in_use",
          `${project}/${id} is used by ${usedBy.join(", ")}; remove that use before deleting it.`,
          { details: { usedBy } },
        );
      }
      await deleteTemplate(ctx, project, id, hash);
      return emptyResponse(204);
    },
  },
];
