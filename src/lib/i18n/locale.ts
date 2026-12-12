export type Locale = "fa" | "en";
export const localeHeader = "x-mym-locale";
export const localeOf = (value: string | null | undefined): Locale => value === "en" ? "en" : "fa";
export const localeFromPath = (path: string): Locale => /^\/en(?:\/|$)/.test(path) ? "en" : "fa";
export const direction = (locale: Locale) => locale === "en" ? "ltr" : "rtl";
export const numberLocale = (locale: Locale) => locale === "en" ? "en-US" : "fa-IR";
export const tehran = "Asia/Tehran";

export function pathFor(locale: Locale, path: string) {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  const stripped = path.replace(/^\/en(?=\/|[?#]|$)/, "");
  const unprefixed = stripped.startsWith("/") ? stripped : "/"+stripped;
  return locale === "en" ? "/en" + (unprefixed === "/" ? "" : unprefixed) : unprefixed;
}

export const websiteFor = (locale: Locale) => locale==="en" ? "https://www.mym.name/" : "https://www.mym.name/fa/";
export const clientPortalFor = (locale: Locale) => websiteFor(locale) + "portal/?new=1";
