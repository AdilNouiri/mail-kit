import type { ScanContext, ScanResult } from "./types.ts";

/**
 * The usage scan (F10.4 to F10.6): git repositories under each root (depth at most 3, no
 * symbolic link, skipping `node_modules`, `dist`, `*.noindex` and `*-wt`), their
 * `package.json` files, and in a consumer its tracked sources (at most 5,000 files). Git
 * runs through `execFile(ctx.git, [...], { env: ctx.env })`. A missing root or an
 * unreadable repository is reported in the result, never thrown.
 */
export function scan(_roots: readonly string[], _ctx: ScanContext): Promise<ScanResult> {
  return Promise.reject(new Error("scan is not implemented yet (T19)."));
}
