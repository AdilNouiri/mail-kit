import type { BuiltInThemeId, Lang, Theme } from "../types.ts";
import { dreamStudio } from "./dream-studio.ts";
import { majordome, majordomeEn } from "./majordome.ts";
export { dreamStudio, majordome, majordomeEn };
export declare const builtInThemes: Readonly<Record<BuiltInThemeId, Theme>>;
export declare function builtInThemeFor(id: BuiltInThemeId, lang: Lang): Theme | undefined;
