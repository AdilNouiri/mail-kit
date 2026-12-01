import { samples } from "../../src/samples.ts";
import { builtInThemes } from "../../src/themes/index.ts";
import type {
  BuiltInThemeId,
  Lang,
  MailContent,
  SampleName,
  Template,
  TemplateBlock,
} from "../../src/types.ts";
import { listTemplates, readTemplate } from "../store.ts";
import {
  htmlResponse,
  type Route,
  type StudioContext,
  StudioError,
  type StudioResponse,
} from "../types.ts";
import { editorPage } from "../views/editor.ts";
import { creatorPage } from "../views/new.ts";
import { templatesData } from "./templates.ts";

const ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const themeIds = Object.keys(builtInThemes) as BuiltInThemeId[];
const sampleNames = Object.keys(samples) as SampleName[];

function validId(value: string, max: number): boolean {
  return value.length >= 2 && value.length <= max && ID_PATTERN.test(value);
}

class CreateRefused extends Error {
  readonly status: number;
  readonly field: string;

  constructor(status: number, field: string, message: string) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

async function exists(ctx: StudioContext, project: string, id: string): Promise<boolean> {
  try {
    await readTemplate(ctx, project, id);
    return true;
  } catch (error) {
    if (error instanceof StudioError && error.status === 404) return false;
    throw error;
  }
}

/** Builds a template with section 4.5's key order; optional keys only when set. */
function ordered(
  head: Pick<Template, "id" | "project" | "name" | "theme" | "lang">,
  body: {
    readonly description?: string | undefined;
    readonly variables: Template["variables"];
    readonly subject: string;
    readonly preheader?: string | undefined;
    readonly footerReason?: string | undefined;
    readonly blocks: readonly TemplateBlock[];
  },
): Template {
  return {
    id: head.id,
    project: head.project,
    name: head.name,
    ...(body.description === undefined ? {} : { description: body.description }),
    theme: head.theme,
    lang: head.lang,
    variables: body.variables,
    subject: body.subject,
    ...(body.preheader === undefined ? {} : { preheader: body.preheader }),
    ...(body.footerReason === undefined ? {} : { footerReason: body.footerReason }),
    blocks: body.blocks,
  };
}

/** The editor's first state for "Create" (F11.6): never written before the owner saves. */
async function draft(ctx: StudioContext, query: URLSearchParams): Promise<Template> {
  const project = query.get("project") ?? "";
  const id = query.get("id") ?? "";
  const name = (query.get("name") ?? "").trim();
  const theme = query.get("theme") ?? "";
  const lang = query.get("lang") ?? "";
  if (!validId(project, 40)) {
    throw new CreateRefused(
      400,
      "project",
      "A project id is 2 to 40 characters of a-z, 0-9 and dashes.",
    );
  }
  if (!validId(id, 60)) {
    throw new CreateRefused(400, "id", "An id is 2 to 60 characters of a-z, 0-9 and dashes.");
  }
  if (name.length < 1 || name.length > 80) {
    throw new CreateRefused(400, "name", "A name is 1 to 80 characters.");
  }
  if (!(themeIds as string[]).includes(theme)) {
    throw new CreateRefused(400, "theme", "Pick a built-in theme.");
  }
  if (lang !== "fr" && lang !== "en") throw new CreateRefused(400, "lang", "Pick fr or en.");
  if (await exists(ctx, project, id)) {
    throw new CreateRefused(409, "id", `${id} is already used in ${project}.`);
  }
  const head = { id, project, name, theme: theme as BuiltInThemeId, lang: lang as Lang };
  const start = query.get("start");
  if (start === "sample") {
    const sample = query.get("sample") ?? "";
    if (!(sampleNames as string[]).includes(sample)) {
      throw new CreateRefused(400, "start", "Pick a sample mail.");
    }
    const content: MailContent = samples[sample as SampleName](head.lang);
    return ordered(head, { ...content, variables: [] });
  }
  if (start === "copy") {
    const [fromProject = "", fromId = "", ...rest] = (query.get("copy") ?? "").split("/");
    if (rest.length > 0 || !validId(fromProject, 40) || !validId(fromId, 60)) {
      throw new CreateRefused(400, "start", "Pick a template to copy.");
    }
    try {
      return ordered(head, (await readTemplate(ctx, fromProject, fromId)).template);
    } catch (error) {
      if (error instanceof StudioError && error.status === 404) {
        throw new CreateRefused(400, "start", `${fromProject}/${fromId} does not exist.`);
      }
      throw error;
    }
  }
  return ordered(head, {
    variables: [],
    subject: "",
    blocks: [{ type: "paragraph", content: "" }],
  });
}

async function creator(
  ctx: StudioContext,
  status: number,
  values?: Record<string, string>,
  error?: { field: string; message: string },
): Promise<StudioResponse> {
  const stored = await listTemplates(ctx);
  const page = creatorPage({
    templates: stored.map(({ project, id }) => ({ project, id })),
    themes: themeIds,
    samples: sampleNames,
    ...(values === undefined ? {} : { values }),
    ...(error === undefined ? {} : { error }),
  });
  return htmlResponse(status, page);
}

/** "used by" comes from the usage scan; the editor still opens when it is not available. */
async function usedBy(ctx: StudioContext, project: string, id: string): Promise<string[] | null> {
  try {
    const data = await templatesData(ctx);
    const row = data.projects
      .find((group) => group.id === project)
      ?.templates.find((template) => template.id === id);
    return row ? [...row.usedBy] : [];
  } catch {
    return null;
  }
}

export const routes: Route[] = [
  {
    method: "GET",
    path: "/new",
    handle: (_request, ctx) => creator(ctx, 200),
  },
  {
    method: "GET",
    path: "/t/:project/:id",
    handle: async (request, ctx) => {
      const { project = "", id = "" } = request.params;
      const query = request.url.searchParams;
      if (query.has("start")) {
        const merged = new URLSearchParams(query);
        merged.set("project", project);
        merged.set("id", id);
        try {
          const template = await draft(ctx, merged);
          return htmlResponse(200, editorPage({ template, hash: null, usedBy: null }));
        } catch (error) {
          if (!(error instanceof CreateRefused)) throw error;
          return creator(ctx, error.status, Object.fromEntries(merged), {
            field: error.field,
            message: error.message,
          });
        }
      }
      const stored = await readTemplate(ctx, project, id);
      const page = editorPage({
        template: stored.template,
        hash: stored.hash,
        usedBy: await usedBy(ctx, project, id),
      });
      return htmlResponse(200, page);
    },
  },
];
