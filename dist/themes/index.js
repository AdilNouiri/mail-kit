import { dreamStudio } from "./dream-studio.js";
import { majordome, majordomeEn } from "./majordome.js";
export { dreamStudio, majordome, majordomeEn };
export const builtInThemes = Object.freeze({
    majordome,
    "dream-studio": dreamStudio,
});
const variants = [majordome, majordomeEn, dreamStudio];
export function builtInThemeFor(id, lang) {
    return variants.find((theme) => theme.id === id && theme.lang === lang);
}
