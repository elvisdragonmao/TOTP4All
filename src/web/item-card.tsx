import { CheckIcon } from "@phosphor-icons/react/Check";
import { ClockIcon } from "@phosphor-icons/react/Clock";
import { CopyIcon } from "@phosphor-icons/react/Copy";
import { GearSixIcon } from "@phosphor-icons/react/GearSix";
import { GlobeIcon } from "@phosphor-icons/react/Globe";
import { KeyholeIcon } from "@phosphor-icons/react/Keyhole";
import { LockKeyIcon } from "@phosphor-icons/react/LockKey";
import { UserCircleIcon } from "@phosphor-icons/react/UserCircle";
import { XCircleIcon } from "@phosphor-icons/react/XCircle";
import { useEffect, useState } from "react";
import type { Item } from "../shared/types.ts";
import { copyText, serverTime, type ServerClock } from "./api.ts";
import { localizedError, useI18n } from "./i18n.ts";

export function AccessIcon({ access, size = 17 }: { access: Item["access"]; size?: number }) {
	const Icon = access === "public" ? GlobeIcon : access === "authenticated" ? UserCircleIcon : LockKeyIcon;
	return <Icon size={size} />;
}

export function ItemCard({ item, clock, onManage, onForget }: { item: Item; clock: ServerClock; onManage?: () => void; onForget?: () => void }) {
	const { t } = useI18n();
	const { now, receivedAt } = clock;
	const [elapsed, setElapsed] = useState(() => performance.now());
	const [copied, setCopied] = useState<string>();
	const [error, setError] = useState<unknown>();
	const remaining = Math.max(0, item.validUntil - (now + Math.max(0, elapsed - receivedAt)));
	const valid = remaining > 0;
	const copiedThisCode = copied === item.code;
	const midpoint = item.code.length / 2;

	useEffect(() => {
		const refresh = () => setElapsed(performance.now());
		const interval = window.setInterval(refresh, 150);
		document.addEventListener("visibilitychange", refresh);
		return () => {
			clearInterval(interval);
			document.removeEventListener("visibilitychange", refresh);
		};
	}, []);

	useEffect(() => {
		if (!copied) return;
		const timeout = setTimeout(() => setCopied(undefined), 1600);
		return () => clearTimeout(timeout);
	}, [copied]);

	async function copyCode() {
		if (serverTime(clock) >= item.validUntil) return;
		setError(undefined);
		try {
			await copyText(item.code);
			setCopied(item.code);
		} catch (cause) {
			setError(cause);
		}
	}

	return (
		<article className="card item-card">
			<div className="item-identity">
				<span className="service-mark">
					<KeyholeIcon size={25} weight="duotone" />
				</span>
				<div className="item-identity-text">
					<h2>{item.name}</h2>
					{item.account && <p className="item-account">{item.account}</p>}
				</div>
				{onManage && (
					<button className="btn btn-ghost btn-square icon-button" onClick={onManage} aria-label={t.manage + " · " + item.name} title={t.manage}>
						<GearSixIcon size={21} />
					</button>
				)}
				{onForget && (
					<button className="btn btn-ghost btn-square icon-button" onClick={onForget} aria-label={t.removeSaved + " · " + item.name} title={t.removeSaved}>
						<XCircleIcon size={21} />
					</button>
				)}
			</div>
			<div className="item-code">
				<span className={"code-digits" + (item.code.length === 8 ? " code-eight" : "")} aria-label={valid ? t.verificationCode + " " + item.code.split("").join(" ") : t.refreshing}>
					{valid ? item.code.slice(0, midpoint) : "–".repeat(midpoint)}
					<span>{valid ? item.code.slice(midpoint) : "–".repeat(midpoint)}</span>
				</span>
				<button className="btn btn-square icon-button code-copy" disabled={!valid} onClick={copyCode} aria-label={t.copyCode} title={t.copyCode}>
					{copiedThisCode ? <CheckIcon size={20} weight="bold" /> : <CopyIcon size={20} />}
				</button>
			</div>
			<progress className="countdown-progress" max={item.period * 1000} value={Math.min(remaining, item.period * 1000)} aria-hidden />
			<div className="item-meta">
				<span>
					<ClockIcon size={16} />
					{valid ? t.secondsLeft.replace("{seconds}", String(Math.ceil(remaining / 1000))) : t.refreshing}
				</span>
				<span>
					<AccessIcon access={item.access} />
					{t[item.access]}
				</span>
			</div>
			<span className="sr-only" role="status">
				{copiedThisCode ? t.copied : ""}
			</span>
			{Boolean(error) && (
				<p className="error-message" role="alert">
					{localizedError(t, error)}
				</p>
			)}
		</article>
	);
}
