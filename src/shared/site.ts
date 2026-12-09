export const siteName = "TOTP4All";
export const languageTags = { en: "en", "zh-TW": "zh-Hant", "zh-CN": "zh-Hans" } as const;
export type Locale = keyof typeof languageTags;

export const locales = ["en", "zh-TW", "zh-CN"] as const;
export const publicPages = ["home", "privacy"] as const;
export type PublicPageName = (typeof publicPages)[number];

export function resolveLocale(value: string | null): Locale {
	return value === "zh-TW" || value === "zh-CN" ? value : "en";
}

export function publicPath(page: PublicPageName, locale: Locale) {
	const prefix = locale === "en" ? "" : "/" + locale;
	return prefix + (page === "home" ? "/" : "/privacy");
}

export const publicRoutes = locales.flatMap(locale => publicPages.map(page => ({ page, locale, path: publicPath(page, locale) })));

export function findPublicRoute(pathname: string) {
	return publicRoutes.find(route => route.path.replace(/\/$/, "") === pathname.replace(/\/$/, ""));
}

export function dashboardPath(locale: Locale) {
	return "/app?lang=" + locale;
}
