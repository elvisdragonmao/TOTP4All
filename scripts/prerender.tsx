import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { languageTags, locales, publicPath, publicRoutes, siteName, type Locale, type PublicPageName } from "../src/shared/site.ts";
import { dictionaries, LocaleContext } from "../src/web/i18n.ts";
import { PublicPage } from "../src/web/public-page.tsx";

const origin = "https://totp.emtech.cc";
const intermediate = new URL("./", import.meta.url);
if (!intermediate.pathname.endsWith("/dist/.prerender/")) throw new Error("Run prerendering through pnpm build");
const dist = new URL("../", intermediate);
const template = await readFile(new URL("index.html", dist), "utf8");
const socialImage = origin + "/social-preview.png";
const socialLocales = { en: "en_US", "zh-TW": "zh_TW", "zh-CN": "zh_CN" };
const imageDescriptions = {
	en: "TOTP4All logo and a sample verification code",
	"zh-TW": "TOTP4All 標誌與驗證碼範例",
	"zh-CN": "TOTP4All 标志与验证码示例"
};

const website = {
	"@type": "WebSite",
	"@id": origin + "/#website",
	name: siteName,
	url: origin + "/",
	inLanguage: locales.map(locale => languageTags[locale])
};

function PageHead({ page, locale }: { page: PublicPageName; locale: Locale }) {
	const messages = dictionaries[locale];
	const title = page === "home" ? `${messages.title} | ${siteName}` : `${messages.privacy} | ${siteName}`;
	const description = page === "home" ? messages.summary : messages.privacySummary;
	const canonical = origin + publicPath(page, locale);
	const webPage = {
		"@type": "WebPage",
		"@id": canonical + "#page",
		url: canonical,
		name: title,
		description,
		inLanguage: languageTags[locale],
		isPartOf: { "@id": website["@id"] }
	};
	const graph = page === "home" ? [website, webPage] : [webPage];
	const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replaceAll("<", "\\u003c");

	return (
		<>
			<title>{title}</title>
			<meta name="description" content={description} />
			<link rel="canonical" href={canonical} />
			{locales.map(value => (
				<link key={value} rel="alternate" hrefLang={languageTags[value]} href={origin + publicPath(page, value)} />
			))}
			<link rel="alternate" hrefLang="x-default" href={origin + publicPath(page, "en")} />
			<meta property="og:type" content="website" />
			<meta property="og:site_name" content={siteName} />
			<meta property="og:title" content={title} />
			<meta property="og:description" content={description} />
			<meta property="og:url" content={canonical} />
			<meta property="og:locale" content={socialLocales[locale]} />
			{locales
				.filter(value => value !== locale)
				.map(value => (
					<meta key={value} property="og:locale:alternate" content={socialLocales[value]} />
				))}
			<meta property="og:image" content={socialImage} />
			<meta property="og:image:type" content="image/png" />
			<meta property="og:image:width" content="1200" />
			<meta property="og:image:height" content="630" />
			<meta property="og:image:alt" content={imageDescriptions[locale]} />
			<meta name="twitter:card" content="summary_large_image" />
			<meta name="twitter:title" content={title} />
			<meta name="twitter:description" content={description} />
			<meta name="twitter:image" content={socialImage} />
			<meta name="twitter:image:alt" content={imageDescriptions[locale]} />
			<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
		</>
	);
}

function documentHtml(locale: Locale, head: string, body = "", interactive = true) {
	const html = template
		.replace('<html lang="en"', '<html lang="' + languageTags[locale] + '"')
		.replace("<title>TOTP4All</title>", () => head)
		.replace('<div id="root"></div>', () => '<div id="root">' + body + "</div>");
	return interactive ? html : html.replace(/<script\b[^>]*\btype="module"[^>]*><\/script>/g, "");
}

function publicBody(locale: Locale, page: PublicPageName | "not-found") {
	return renderToString(
		<LocaleContext value={locale}>
			<PublicPage page={page} />
		</LocaleContext>
	);
}

function hiddenHead(title: string) {
	return renderToStaticMarkup(
		<>
			<title>{siteName + " · " + title}</title>
			<meta name="robots" content="noindex, nofollow" />
		</>
	);
}

if (!template.includes("<title>TOTP4All</title>") || !template.includes('<div id="root"></div>')) {
	throw new Error("Vite HTML template is missing the prerender insertion points");
}

for (const { page, locale, path } of publicRoutes) {
	const file = new URL("." + path + (path.endsWith("/") ? "index.html" : ".html"), dist);
	await mkdir(new URL("./", file), { recursive: true });
	await writeFile(file, documentHtml(locale, renderToStaticMarkup(<PageHead page={page} locale={locale} />), publicBody(locale, page)));
}

const urls = publicRoutes.map(({ page, path }) => {
	const alternates = locales.map(locale => `    <xhtml:link rel="alternate" hreflang="${languageTags[locale]}" href="${origin + publicPath(page, locale)}" />`);
	alternates.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${origin + publicPath(page, "en")}" />`);
	return ["  <url>", `    <loc>${origin + path}</loc>`, ...alternates, "  </url>"].join("\n");
});

await Promise.all([
	writeFile(new URL("app.html", dist), documentHtml("en", hiddenHead(dictionaries.en.dashboard))),
	writeFile(new URL("share.html", dist), documentHtml("en", hiddenHead(dictionaries.en.sharedTitle))),
	writeFile(new URL("404.html", dist), documentHtml("en", hiddenHead(dictionaries.en.notFound), publicBody("en", "not-found"), false)),
	writeFile(
		new URL("sitemap.xml", dist),
		['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">', ...urls, "</urlset>", ""].join("\n")
	),
	writeFile(new URL("robots.txt", dist), `User-agent: *\nDisallow: /api$\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`)
]);

await rm(intermediate, { recursive: true });
console.log(`Prerendered ${publicRoutes.length} public pages and generated sitemap.xml`);
