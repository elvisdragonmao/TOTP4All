import { BookmarkSimpleIcon } from "@phosphor-icons/react/BookmarkSimple";
import { CheckIcon } from "@phosphor-icons/react/Check";
import { KeyholeIcon } from "@phosphor-icons/react/Keyhole";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { dashboardPath, publicPath } from "../shared/site.ts";
import type { Session } from "../shared/types.ts";
import { ApiError, api, useShared } from "./api.ts";
import { LoginPanel, Status } from "./common.tsx";
import { localizedError, useI18n } from "./i18n.ts";
import { ItemCard } from "./item-card.tsx";

const storageKey = "totp4all:share-return";

function readShareToken() {
	const fragment = window.location.hash.slice(1);
	const returned = ["done", "failed"].includes(new URLSearchParams(location.search).get("auth") ?? "");
	const candidate = fragment || (returned ? sessionStorage.getItem(storageKey) : null) || "";
	return /^[A-Za-z0-9_-]{43}$/.test(candidate) ? candidate : null;
}

export default function SharedPage({ session, sessionError, retrySession }: { session?: Session; sessionError?: unknown; retrySession: () => void }) {
	const { locale, t } = useI18n();
	const client = useQueryClient();
	const [token, setToken] = useState(readShareToken);
	const [error, setError] = useState<unknown>();
	const [saving, setSaving] = useState(false);
	const [switching, setSwitching] = useState(false);
	const shared = useShared(token, session?.user?.id, Boolean(session));

	useEffect(() => {
		if (token && !location.hash) {
			const url = new URL(location.href);
			url.hash = token;
			if (url.searchParams.get("auth") === "done") url.searchParams.delete("auth");
			history.replaceState(null, "", url);
		}
		sessionStorage.removeItem(storageKey);
		const readFragment = () => {
			setToken(readShareToken());
			setSwitching(false);
			setError(undefined);
		};
		window.addEventListener("hashchange", readFragment);
		return () => window.removeEventListener("hashchange", readFragment);
	}, [token]);

	async function save() {
		setSaving(true);
		setError(undefined);
		try {
			await api("/shared/save", "POST", { token });
			await Promise.all([shared.refetch(), client.invalidateQueries({ queryKey: ["items"] })]);
		} catch (cause) {
			setError(cause);
		} finally {
			setSaving(false);
		}
	}

	function remember() {
		if (token) sessionStorage.setItem(storageKey, token);
	}

	if (switching || (shared.error instanceof ApiError && shared.error.status === 401)) {
		return (
			<main id="content" className="center-main">
				<LoginPanel session={session} error={sessionError} retry={retrySession} returnTo="/share" alternative={switching} onProvider={remember} />
			</main>
		);
	}

	if (!token || (shared.error instanceof ApiError && shared.error.status === 404)) {
		return (
			<main id="content" className="center-main">
				<section className="center-panel">
					<span className="panel-icon">
						<KeyholeIcon size={30} weight="duotone" />
					</span>
					<h1>{t.unavailable}</h1>
					<p className="muted">{t.unavailableBody}</p>
					{token && session?.providers.length ? (
						<div className="alt-login">
							<button className="btn" onClick={() => setSwitching(true)}>
								{t.signInAnother}
							</button>
						</div>
					) : null}
					<a className="inline-link back-link" href={session?.user ? dashboardPath(locale) : publicPath("home", locale)}>
						{session?.user ? t.dashboard : t.backHome}
					</a>
				</section>
			</main>
		);
	}

	if (shared.isPending || shared.isError) {
		return (
			<main id="content" className="center-main">
				<Status
					error={sessionError || shared.error}
					retry={
						sessionError
							? retrySession
							: () => {
									void shared.refetch();
								}
					}
				/>
			</main>
		);
	}

	const { item } = shared.data;
	return (
		<main id="content" className="center-main">
			<section className="center-panel shared-panel">
				<h1>{t.sharedTitle}</h1>
				<ItemCard item={item} clock={shared.data} />
				{!session?.user && (
					<button className="btn" onClick={() => setSwitching(true)}>
						{t.signIn}
					</button>
				)}
				{session?.user && item.relation === "saved" && (
					<button className="btn" onClick={save} disabled={saving || item.saved}>
						{item.saved ? <CheckIcon size={20} /> : <BookmarkSimpleIcon size={21} />}
						{item.saved ? t.savedToDashboard : t.saveToDashboard}
					</button>
				)}
				{Boolean(error) && (
					<p className="error-message" role="alert">
						{localizedError(t, error)}
					</p>
				)}
			</section>
		</main>
	);
}
