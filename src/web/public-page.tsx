import { publicPath, type PublicPageName } from "../shared/site.ts";
import { Footer, Header } from "./common.tsx";
import { Home } from "./home.tsx";
import { useI18n } from "./i18n.ts";
import { Privacy } from "./privacy.tsx";

export function NotFound() {
	const { locale, t } = useI18n();
	return (
		<main id="content" className="center-main">
			<section className="center-panel">
				<h1>{t.notFound}</h1>
				<a className="inline-link back-link" href={publicPath("home", locale)}>
					{t.backHome}
				</a>
			</section>
		</main>
	);
}

export function PublicPage({ page, signedIn = false }: { page: PublicPageName | "not-found"; signedIn?: boolean }) {
	return (
		<>
			<Header dashboard={signedIn} publicPage={page === "not-found" ? "home" : page} />
			{page === "home" ? <Home signedIn={signedIn} /> : page === "privacy" ? <Privacy /> : <NotFound />}
			<Footer />
		</>
	);
}
