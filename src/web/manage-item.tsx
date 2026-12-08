import { ArrowClockwiseIcon } from "@phosphor-icons/react/ArrowClockwise";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react/EnvelopeSimple";
import { GithubLogoIcon } from "@phosphor-icons/react/GithubLogo";
import { GoogleLogoIcon } from "@phosphor-icons/react/GoogleLogo";
import { LinkIcon } from "@phosphor-icons/react/Link";
import { TrashIcon } from "@phosphor-icons/react/Trash";
import { UserPlusIcon } from "@phosphor-icons/react/UserPlus";
import { XIcon } from "@phosphor-icons/react/X";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { accessOptions, grantKinds, type Access, type GrantKind, type Item, type Sharing } from "../shared/types.ts";
import { api, copyText, shareUrl } from "./api.ts";
import { Modal, Status } from "./common.tsx";
import { localizedError, useI18n } from "./i18n.ts";

const visibilityDescription = { restricted: "restrictedDesc", authenticated: "authenticatedDesc", public: "publicDesc" } as const;
const grantIcons = { email: EnvelopeSimpleIcon, google: GoogleLogoIcon, github: GithubLogoIcon };

export function ManageItem({ item, onClose, onUpdate }: { item: Item; onClose: () => void; onUpdate: (message: string) => Promise<void> }) {
	const { t } = useI18n();
	const client = useQueryClient();
	const queryKey = ["sharing", item.id];
	const base = "/items/" + item.id;
	const sharing = useQuery({ queryKey, queryFn: () => api<Sharing>(base + "/sharing") });
	const [name, setName] = useState(item.name);
	const [account, setAccount] = useState(item.account);
	const [access, setAccess] = useState(item.access);
	const [kind, setKind] = useState<GrantKind>("email");
	const [value, setValue] = useState("");
	const [busy, setBusy] = useState(false);
	const [notice, setNotice] = useState("");
	const [error, setError] = useState<unknown>();
	const [confirm, setConfirm] = useState<"rotate" | "delete">();
	const dirty = name.trim() !== item.name || account.trim() !== item.account || access !== item.access;

	async function act(action: () => Promise<void>) {
		setBusy(true);
		setError(undefined);
		setNotice("");
		try {
			await action();
		} catch (cause) {
			setError(cause);
		} finally {
			setBusy(false);
		}
	}

	function submit(event: FormEvent) {
		event.preventDefault();
		void act(async () => {
			await api(base, "PATCH", { name, account, access });
			await onUpdate(t.changesSaved);
			setNotice(t.changesSaved);
		});
	}

	function grant(event: FormEvent) {
		event.preventDefault();
		void act(async () => {
			await api(base + "/grants", "POST", { kind, value });
			setValue("");
			await client.invalidateQueries({ queryKey });
			setNotice(t.personAdded);
		});
	}

	function runConfirm() {
		void act(async () => {
			if (confirm === "rotate") {
				await api(base + "/rotate-link", "POST");
				await client.invalidateQueries({ queryKey });
				setNotice(t.linkReplaced);
			} else {
				await api(base, "DELETE");
				onClose();
				await onUpdate(t.removed);
			}
			setConfirm(undefined);
		});
	}

	return (
		<Modal
			title={t.shareTitle}
			onClose={() => {
				if (!busy) onClose();
			}}
		>
			<div className="form-stack">
				<form onSubmit={submit} className="form-stack">
					<label className="form-field">
						{t.serviceName}
						<input className="input" value={name} onChange={event => setName(event.target.value)} required maxLength={100} />
					</label>
					<label className="form-field">
						{t.account}
						<input className="input" value={account} onChange={event => setAccount(event.target.value)} maxLength={150} />
					</label>
					<label className="form-field">
						{t.linkAccess}
						<select className="select" value={access} onChange={event => setAccess(event.target.value as Access)} aria-describedby="link-visibility">
							{accessOptions.map(value => (
								<option key={value} value={value}>
									{t[value]}
								</option>
							))}
						</select>
					</label>
					<p id="link-visibility" className="muted">
						{t[visibilityDescription[access]]}
					</p>
					<div className="form-actions">
						<button className="btn btn-primary" disabled={!dirty || busy} type="submit">
							{t.save}
						</button>
					</div>
				</form>
				<hr className="dialog-divider" />
				{sharing.isPending || sharing.isError ? (
					<Status
						error={sharing.error}
						retry={() => {
							void sharing.refetch();
						}}
					/>
				) : (
					<>
						<section className="owner-section">
							<div className="link-actions">
								<button
									className="btn"
									type="button"
									disabled={busy}
									onClick={() => {
										void act(async () => {
											await copyText(shareUrl(sharing.data.link));
											setNotice(t.linkCopied);
										});
									}}
								>
									<LinkIcon size={19} />
									{t.copyLink}
								</button>
								<button className="btn btn-ghost" type="button" disabled={busy} onClick={() => setConfirm("rotate")}>
									<ArrowClockwiseIcon size={19} />
									{t.rotateLink}
								</button>
							</div>
						</section>
						<section className="owner-section">
							<h3>{t.allowlist}</h3>
							<p className="muted">{t.allowlistHint}</p>
							<form className="grant-form" onSubmit={grant}>
								<select
									className="select w-full"
									aria-label={t.grantKind}
									value={kind}
									onChange={event => {
										setKind(event.target.value as GrantKind);
										setValue("");
									}}
								>
									{grantKinds.map(option => (
										<option key={option} value={option}>
											{t[option]}
										</option>
									))}
								</select>
								<input
									className="input w-full"
									aria-label={t.grantValue}
									type={kind === "github" ? "text" : "email"}
									value={value}
									onChange={event => setValue(event.target.value)}
									placeholder={kind === "github" ? "@username" : "name@example.org"}
									required
									maxLength={254}
								/>
								<button className="btn" disabled={busy} type="submit">
									<UserPlusIcon size={19} />
									{t.addPerson}
								</button>
							</form>
							{sharing.data.grants.length > 0 && (
								<ul className="grant-list">
									{sharing.data.grants.map(entry => {
										const Icon = grantIcons[entry.kind];
										return (
											<li className="grant-row" key={entry.id}>
												<Icon size={21} aria-label={t[entry.kind]} />
												<div>{entry.label}</div>
												<button
													className="btn btn-ghost btn-square icon-button"
													type="button"
													disabled={busy}
													aria-label={t.revoke + " · " + entry.label}
													title={t.revoke}
													onClick={() => {
														void act(async () => {
															await api(base + "/grants/" + entry.id, "DELETE");
															await client.invalidateQueries({ queryKey });
															setNotice(t.personRemoved);
														});
													}}
												>
													<XIcon size={18} />
												</button>
											</li>
										);
									})}
								</ul>
							)}
						</section>
					</>
				)}
				{Boolean(error) && (
					<p className="error-message" role="alert">
						{localizedError(t, error)}
					</p>
				)}
				<div role="status" aria-live="polite" className={notice ? "text-success" : "sr-only"}>
					{notice}
				</div>
				{confirm ? (
					<div className="form-stack">
						<p>{confirm === "rotate" ? t.rotateConfirm : t.deleteConfirm}</p>
						<div className="form-actions">
							<button className="btn btn-ghost" type="button" disabled={busy} onClick={() => setConfirm(undefined)}>
								{t.cancel}
							</button>
							<button className={"btn " + (confirm === "delete" ? "btn-error" : "btn-primary")} type="button" disabled={busy} onClick={runConfirm}>
								{confirm === "delete" ? t.delete : t.rotateLink}
							</button>
						</div>
					</div>
				) : (
					<button className="btn btn-ghost danger-link" type="button" disabled={busy} onClick={() => setConfirm("delete")}>
						<TrashIcon size={19} />
						{t.delete}
					</button>
				)}
			</div>
		</Modal>
	);
}
