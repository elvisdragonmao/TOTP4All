import { SignOutIcon } from "@phosphor-icons/react/SignOut";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, useSession } from "./api.ts";
import { Footer, Header, LoginPanel, Status } from "./common.tsx";
import { Home } from "./home.tsx";
import { LocaleContext, resolveLocale, useI18n, type Locale } from "./i18n.ts";
import { Privacy } from "./privacy.tsx";
import "./styles.css";

const Dashboard = lazy(() => import("./dashboard.tsx"));
const SharedPage = lazy(() => import("./shared-page.tsx"));
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const localeKey = "totp4all:locale";

function loadLocale() {
	return resolveLocale(new URLSearchParams(location.search).get("lang") ?? localStorage.getItem(localeKey));
}

function App({ onLocale }: { onLocale: (locale: Locale) => void }) {
	const { locale, t } = useI18n();
	const session = useSession();
	const user = session.data?.user;
	const path = window.location.pathname.replace(/\/+$/, "") || "/";
	const [logoutError, setLogoutError] = useState<unknown>();
	const [loggingOut, setLoggingOut] = useState(false);

	useEffect(() => {
		document.documentElement.lang = locale;
		const title = path === "/app" ? t.dashboard : path === "/share" ? t.sharedTitle : path === "/privacy" ? t.privacy : t.title;
		document.title = "TOTP4All · " + title;
		document.querySelector('meta[name="description"]')?.setAttribute("content", t.summary);
		if (path !== "/" && path !== "/privacy") {
			const tag = document.createElement("meta");
			tag.name = "robots";
			tag.content = "noindex, nofollow";
			document.head.append(tag);
			return () => tag.remove();
		}
	}, [locale, path, t]);

	async function logout() {
		setLoggingOut(true);
		setLogoutError(undefined);
		try {
			await api("/logout", "POST");
			client.clear();
			window.location.replace(path === "/share" ? window.location.href : "/");
		} catch (error) {
			setLogoutError(error);
			setLoggingOut(false);
		}
	}

	const actions =
		user && path === "/app" ? (
			<div className="profile-action">
				<span className="profile-name" title={user.account}>
					{user.name}
				</span>
				<button
					className="btn btn-ghost btn-square icon-button"
					aria-label={t.signOut}
					title={t.signOut}
					onClick={() => {
						void logout();
					}}
					disabled={loggingOut}
				>
					<SignOutIcon size={21} />
				</button>
			</div>
		) : undefined;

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
				{path === "/" ? (
					<Home signedIn={Boolean(user)} />
				) : path === "/app" ? (
					user ? (
						<Dashboard user={user} />
					) : (
						<main id="content" className="center-main">
							<LoginPanel
								session={session.data}
								error={session.error}
								retry={() => {
									void session.refetch();
								}}
								returnTo="/app"
							/>
						</main>
					)
				) : path === "/privacy" ? (
					<Privacy />
				) : path === "/share" ? (
					<SharedPage
						session={session.data}
						sessionError={session.error}
						retrySession={() => {
							void session.refetch();
						}}
					/>
				) : (
					<main id="content" className="center-main">
						<section className="center-panel">
							<h1>{t.notFound}</h1>
							<a className="inline-link back-link" href="/">
								{t.backHome}
							</a>
						</section>
					</main>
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
		localStorage.setItem(localeKey, next);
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

createRoot(document.getElementById("root")!).render(<Root />);
