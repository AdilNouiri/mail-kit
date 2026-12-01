import { type ShipResult, type ShipStep, type StudioContext, StudioError } from "./types.ts";

/** A failed ship (F12.3): the answer is 500 `{ error: { code: "ship_failed", step, output } }`. */
export class ShipError extends StudioError {
  readonly step: ShipStep;

  constructor(step: ShipStep, output: string, branch?: string) {
    super(500, "ship_failed", `Ship failed at the step "${step}".`, {
      details: { step, output, ...(branch === undefined ? {} : { branch }) },
    });
    this.step = step;
  }
}

/**
 * Ships `files` (equal to `changedFiles(ctx)`, else a 409) as a draft pull request (F12):
 * a temporary worktree from `origin/main` on `studio/<yyyymmdd-hhmmss>` from `ctx.now()`,
 * the files copied or removed, `src/templates/` rebuilt, `--verify` and the template tests,
 * commit, push, `gh pr create --draft`; the worktree removed in `finally`. Throws
 * `ShipError` with the failing step; `branch` is set when a commit was kept.
 */
export function ship(_files: readonly string[], _ctx: StudioContext): Promise<ShipResult> {
  return Promise.reject(new Error("ship is not implemented yet (T24)."));
}
