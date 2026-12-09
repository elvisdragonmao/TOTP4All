import { ArrowLeftIcon } from "@phosphor-icons/react/ArrowLeft";
import { ArrowSquareOutIcon } from "@phosphor-icons/react/ArrowSquareOut";
import { CaretDownIcon } from "@phosphor-icons/react/CaretDown";
import { CheckIcon } from "@phosphor-icons/react/Check";
import { CircleNotchIcon } from "@phosphor-icons/react/CircleNotch";
import { GithubLogoIcon } from "@phosphor-icons/react/GithubLogo";
import { GlobeIcon } from "@phosphor-icons/react/Globe";
import { GoogleLogoIcon } from "@phosphor-icons/react/GoogleLogo";
import { ShieldCheckIcon } from "@phosphor-icons/react/ShieldCheck";
import { StarIcon } from "@phosphor-icons/react/Star";
import { XIcon } from "@phosphor-icons/react/X";
import { useEffect, useId, useRef, type ClipboardEventHandler, type ReactNode } from "react";
import { dashboardPath, languageTags, locales, publicPath, resolveLocale, type Locale, type PublicPageName } from "../shared/site.ts";
import type { Session } from "../shared/types.ts";
import { languages, localizedError, useI18n } from "./i18n.ts";

export const repository = "https://github.com/elvisdragonmao/TOTP4All";
export const googleSettings = "https://myaccount.google.com/two-step-verification/authenticator";

export function Header({ dashboard, publicPage, onLocale, userActions }: { dashboard: boolean; publicPage?: PublicPageName; onLocale?: (locale: Locale) => void; userActions?: ReactNode }) {
	const { t, locale } = useI18n();
	const home = publicPath("home", locale);
	return (
		<header className="site-header">
			<div className="shell header-inner">
				<a href={home} className="brand" aria-label={t.home + " · TOTP4All"}>
					<span className="brand-icon">
						<ShieldCheckIcon size={23} weight="bold" />
					</span>
					<span>
						TOTP<span className="brand-accent">4</span>All
					</span>
				</a>
				<nav className="header-nav" aria-label="TOTP4All">
					<a className="guide-nav" href={home + "#guide"}>
						{t.guide}
					</a>
					{publicPage ? (
						<details className="language-menu">
							<summary className="language-control" aria-label={t.language + " · " + languages[locale]}>
								<GlobeIcon size={20} aria-hidden />
								{languages[locale]}
								<CaretDownIcon size={13} aria-hidden />
							</summary>
							<ul>
								{locales.map(value => (
									<li key={value}>
										<a href={publicPath(publicPage, value)} hrefLang={languageTags[value]} lang={languageTags[value]} aria-current={value === locale ? "page" : undefined}>
											{languages[value]}
										</a>
									</li>
								))}
							</ul>
						</details>
					) : (
						<label className="language-control" title={t.language}>
							<GlobeIcon size={20} aria-hidden />
							<select aria-label={t.language} value={locale} onChange={event => onLocale?.(resolveLocale(event.target.value))}>
								{locales.map(value => (
									<option value={value} key={value}>
										{languages[value]}
									</option>
								))}
							</select>
							<CaretDownIcon size={13} aria-hidden />
						</label>
					)}
					{userActions ?? (
						<a href={dashboardPath(locale)} className="btn btn-sm header-button">
							{dashboard ? t.dashboard : t.signIn}
						</a>
					)}
				</nav>
			</div>
		</header>
	);
}

export function Footer() {
	const { t, locale } = useI18n();
	return (
		<footer className="site-footer">
			<div className="shell footer-inner">
				<a className="author-link" href="https://github.com/elvisdragonmao" target="_blank" rel="noreferrer">
					{t.author}
				</a>
				<div className="footer-links">
					<a href={publicPath("privacy", locale)}>{t.privacy}</a>
					<a className="footer-star" href={repository} target="_blank" rel="noreferrer">
						<StarIcon size={18} />
						{t.star}
						<ArrowSquareOutIcon size={15} />
					</a>
				</div>
			</div>
		</footer>
	);
}

export function GoogleHelp({ setup = false }: { setup?: boolean }) {
	const { t } = useI18n();
	return (
		<div className="google-help">
			{setup && <p>{t.anySetup}</p>}
			<a className="inline-link" href={googleSettings} target="_blank" rel="noreferrer">
				{t.googleSettings}
				<ArrowSquareOutIcon size={16} />
			</a>
			<p>{t.googlePasskey}</p>
		</div>
	);
}

export function Modal({ title, children, onClose, onPaste }: { title: string; children: ReactNode; onClose: () => void; onPaste?: ClipboardEventHandler<HTMLDialogElement> }) {
	const ref = useRef<HTMLDialogElement>(null);
	const titleId = useId();
	const { t } = useI18n();
	useEffect(() => {
		const dialog = ref.current;
		if (!dialog) return;
		dialog.showModal();
		return () => dialog.close();
	}, []);
	return (
		<dialog
			ref={ref}
			className="modal"
			aria-labelledby={titleId}
			onPaste={onPaste}
			onCancel={event => {
				event.preventDefault();
				onClose();
			}}
			onClick={event => {
				if (event.target === event.currentTarget) onClose();
			}}
		>
			<div className="modal-box dialog-box">
				<div className="dialog-header">
					<h2 id={titleId}>{title}</h2>
					<button type="button" className="btn btn-ghost btn-square icon-button" onClick={onClose} aria-label={t.close}>
						<XIcon size={21} />
					</button>
				</div>
				{children}
			</div>
		</dialog>
	);
}

export function Status({ error, retry }: { error?: unknown; retry?: () => void }) {
	const { t } = useI18n();
	if (error) {
		return (
			<div className="error-message" role="alert">
				{localizedError(t, error)}
				{retry && (
					<button className="btn btn-sm" type="button" onClick={retry}>
						{t.retry}
					</button>
				)}
			</div>
		);
	}
	return (
		<div className="loading-message" role="status">
			<CircleNotchIcon size={22} className="motion-safe:animate-spin" />
			{t.loading}
		</div>
	);
}

export function Notice({ message }: { message: string }) {
	return (
		<div className="notice-slot" role="status" aria-live="polite">
			{message && (
				<span className="notice">
					<CheckIcon size={19} weight="bold" />
					{message}
				</span>
			)}
		</div>
	);
}

export function LoginPanel({
	session,
	returnTo,
	retry,
	error,
	alternative = false,
	onProvider
}: {
	onProvider?: () => void;
	session?: Session;
	returnTo: "/app" | "/share";
	retry?: () => void;
	error?: unknown;
	alternative?: boolean;
}) {
	const { t, locale } = useI18n();
	const failed = new URLSearchParams(window.location.search).get("auth") === "failed";
	return (
		<section className="center-panel login-panel">
			<span className="panel-icon">
				<ShieldCheckIcon size={32} weight="duotone" />
			</span>
			<h1>{alternative ? t.signInAnother : returnTo === "/share" ? t.sharedSignIn : t.loginTitle}</h1>
			{failed && (
				<div className="error-message" role="alert">
					{t.authFailed}
				</div>
			)}
			{!session && <Status error={error} retry={retry} />}
			{session?.providers.length === 0 && <p className="muted">{t.loginUnavailable}</p>}
			{session?.providers.length ? (
				<div className="login-buttons">
					{session.providers.map(provider => (
						<a className="btn btn-lg" key={provider} onClick={onProvider} href={"/api/auth/" + provider + "?return=" + encodeURIComponent(returnTo)}>
							{provider === "google" ? <GoogleLogoIcon size={24} weight="bold" /> : <GithubLogoIcon size={24} weight="fill" />}
							{provider === "google" ? t.continueGoogle : t.continueGitHub}
						</a>
					))}
				</div>
			) : null}
			<a className="inline-link back-link" href={publicPath("home", locale)}>
				<ArrowLeftIcon size={17} />
				{t.backHome}
			</a>
		</section>
	);
}
