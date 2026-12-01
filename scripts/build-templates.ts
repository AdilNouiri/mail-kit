import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { TemplateCheckError } from "./template-check.ts";

export interface BuildOptions {
  /** The repository root holding `templates/` and `src/templates/` (a temporary one in tests). */
  readonly root: string;
  /** Build only this project's module; every project when absent. */
  readonly project?: string;
  /** Write nothing; report each module that differs from its files as `stale`. */
  readonly verify: boolean;
}

export type ModuleStatus = "unchanged" | "written" | "deleted" | "stale";

export interface ModuleResult {
  readonly project: string;
  /** Relative to `root`: `src/templates/<project>.ts`. */
  readonly path: string;
  /**
   * `written` or `deleted` (a module whose folder has no template left) when building;
   * `stale` under `verify` for a module that differs, is missing, or has no folder.
   */
  readonly status: ModuleStatus;
}

export interface BuildResult {
  /** Invalid files (F9.8); nothing is written when it is not empty. */
  readonly errors: readonly TemplateCheckError[];
  /** One entry per project built or verified, sorted by project. */
  readonly modules: readonly ModuleResult[];
}

async function listNames(dir: string, suffix: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { recursive: true });
    return entries.filter((name) => name.endsWith(suffix));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

/**
 * Compiles `templates/<project>/*.json` into `src/templates/<project>.ts` (F9.6), or with
 * `verify` checks that every module matches its files. Until T18, an empty registry is a
 * valid build with nothing to do, so `--verify` passes in the check.
 */
export async function buildTemplates(options: BuildOptions): Promise<BuildResult> {
  const files = await listNames(join(options.root, "templates"), ".json");
  const modules = await listNames(join(options.root, "src", "templates"), ".ts");
  if (files.length === 0 && modules.length === 0) return { errors: [], modules: [] };
  throw new Error("buildTemplates is not implemented yet (T18).");
}

const usage = "usage: node scripts/build-templates.ts [--verify] [--project <id>]";

/** Exit code: 0 done, 1 an invalid file or a stale module, 2 a bad option. */
export async function main(argv: readonly string[]): Promise<number> {
  let verify = false;
  let project: string | undefined;
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--verify") verify = true;
    else if (arg === "--project" && argv[index + 1] !== undefined) project = argv[++index];
    else {
      console.error(usage);
      return 2;
    }
  }
  const root = fileURLToPath(new URL("..", import.meta.url));
  const result = await buildTemplates({ root, verify, ...(project ? { project } : {}) });
  for (const error of result.errors) {
    console.error(`${error.path}: ${error.field}: ${error.message}`);
  }
  const stale = result.modules.filter((module) => module.status === "stale");
  for (const module of stale) {
    console.error(`${module.path} differs from its templates: run npm run build-templates`);
  }
  for (const module of result.modules) {
    if (module.status === "written" || module.status === "deleted") {
      console.log(`${module.status} ${module.path}`);
    }
  }
  return result.errors.length > 0 || stale.length > 0 ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)));
}
