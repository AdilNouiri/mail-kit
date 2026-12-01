import { ensureStudioCss } from "./helpers.ts";

/** Vitest `globalSetup`: builds `studio/public/studio.css` once, fresh, before the tests. */
export default async function setup(): Promise<void> {
  await ensureStudioCss(true);
}
