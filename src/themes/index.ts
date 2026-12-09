import type { BuiltInThemeId, Lang, Theme } from "../types.ts";
import { dreamStudio } from "./dream-studio.ts";
import { majordome, majordomeEn } from "./majordome.ts";

export { dreamStudio, majordome, majordomeEn };

export const builtInThemes: Readonly<Record<BuiltInThemeId, Theme>> = Object.freeze({
  majordome,
  "dream-studio": dreamStudio,
});

const variants: readonly Theme[] = [majordome, majordomeEn, dreamStudio];

export function builtInThemeFor(id: BuiltInThemeId, lang: Lang): Theme | undefined {
  return variants.find((theme) => theme.id === id && theme.lang === lang);
}
