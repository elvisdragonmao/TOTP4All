import { SignOutIcon } from "@phosphor-icons/react/SignOut";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { findPublicRoute, languageTags, publicPath, resolveLocale, siteName, type Locale } from "../shared/site.ts";
import { trackPageview } from "./analytics.ts";
import { api, useSession } from "./api.ts";
import { Footer, Header, LoginPanel, Status } from "./common.tsx";
import { LocaleContext, useI18n } from "./i18n.ts";
import { NotFound, PublicPage } from "./public-page.tsx";
import "./styles.css";

const Dashboard = lazy(() => import("./dashboard.tsx"));
const SharedPage = lazy(() => import("./shared-page.tsx"));
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const localeKey = "totp4all:locale";
const path = location.pathname.replace(/\/$/, "") || "/";
const publicRoute = findPublicRoute(location.pathname);

function loadLocale() {
	return publicRoute?.locale ?? resolveLocale(new URLSearchParams(location.search).get("lang") ?? localStorage.getItem(localeKey));
}

function App({ onLocale }: { onLocale: (locale: Locale) => void }) {
	const { locale, t } = useI18n();
	const session = useSession();
	const user = session.data?.user;
	const [logoutError, setLogoutError] = useState<unknown>();
	const [loggingOut, setLoggingOut] = useState(false);

	useEffect(() => {
		localStorage.setItem(localeKey, locale);
		if (publicRoute) return;
		const title = path === "/app" ? t.dashboard : path === "/share" ? t.sharedTitle : t.notFound;
		document.documentElement.lang = languageTags[locale];
		document.title = siteName + " · " + title;
	}, [locale, t]);

	async function logout() {
		setLoggingOut(true);
		setLogoutError(undefined);
		try {
			await api("/logout", "POST");
			client.clear();
			window.location.replace(path === "/share" ? window.location.href : publicPath("home", locale));
		} catch (error) {
			setLogoutError(error);
			setLoggingOut(false);
		}
	}

	if (publicRoute) return <PublicPage page={publicRoute.page} signedIn={Boolean(user)} />;

	const actions =
		user && path === "/app" ? (
			<div className="profile-action">
				<span className="profile-name" title={user.account}>
					{user.name}
				</span>
				<button className="btn btn-ghost btn-square icon-button" aria-label={t.signOut} title={t.signOut} onClick={() => void logout()} disabled={loggingOut}>
					<SignOutIcon size={21} />
				</button>
			</div>
		) : undefined;

	const retrySession = () => void session.refetch();
	return (
		<>
			<Header onLocale={onLocale} dashboard={Boolean(user)} userActions={actions} />
			{Boolean(logoutError) && (
				<div className="shell">
					<Status error={logoutError} />
				</div>
			)}
			<Suspense
				fallback={
					<main className="center-main">
						<Status />
					</main>
				}
			>
				{path === "/app" ? (
					user ? (
						<Dashboard user={user} />
					) : (
						<main id="content" className="center-main">
							<LoginPanel session={session.data} error={session.error} retry={retrySession} returnTo="/app" />
						</main>
					)
				) : path === "/share" ? (
					<SharedPage session={session.data} sessionError={session.error} retrySession={retrySession} />
				) : (
					<NotFound />
				)}
			</Suspense>
			<Footer />
		</>
	);
}

function Root() {
	const [locale, setLocale] = useState(loadLocale);

	function changeLocale(next: Locale) {
		setLocale(next);
		const url = new URL(location.href);
		url.searchParams.set("lang", next);
		history.replaceState(null, "", url);
	}

	return (
		<QueryClientProvider client={client}>
			<LocaleContext value={locale}>
				<App onLocale={changeLocale} />
			</LocaleContext>
		</QueryClientProvider>
	);
}

if (publicRoute) trackPageview(publicPath(publicRoute.page, publicRoute.locale), siteName);

const root = document.getElementById("root")!;
if (publicRoute && root.hasChildNodes()) {
	hydrateRoot(root, <Root />);
} else {
	createRoot(root).render(<Root />);
}
