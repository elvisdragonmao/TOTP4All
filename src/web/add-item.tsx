import { CheckCircleIcon } from "@phosphor-icons/react/CheckCircle";
import { ImageIcon } from "@phosphor-icons/react/Image";
import { KeyIcon } from "@phosphor-icons/react/Key";
import { QrCodeIcon } from "@phosphor-icons/react/QrCode";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { algorithms, type Algorithm, type TotpSetup } from "../shared/types.ts";
import { api } from "./api.ts";
import { GoogleHelp, Modal } from "./common.tsx";
import { localizedError, useI18n } from "./i18n.ts";

const initial: TotpSetup = { name: "", account: "", secret: "", algorithm: "SHA1", digits: 6, period: 30 };

export function AddItem({ onClose, onAdded }: { onClose: () => void; onAdded: () => Promise<void> }) {
	const { t } = useI18n();
	const [mode, setMode] = useState<"qr" | "secret">("qr");
	const [draft, setDraft] = useState(initial);
	const [qrReady, setQrReady] = useState(false);
	const [scanning, setScanning] = useState(false);
	const [dragging, setDragging] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<unknown>();
	const scanCounter = useRef(0);

	function update<K extends keyof TotpSetup>(key: K, value: TotpSetup[K]) {
		setDraft(current => ({ ...current, [key]: value }));
	}

	async function scan(file?: File) {
		if (!file) return;
		const id = ++scanCounter.current;
		setError(undefined);
		setScanning(true);
		setQrReady(false);
		try {
			const { scanQr } = await import("./qr.ts");
			const setup = await scanQr(file);
			if (id !== scanCounter.current) return;
			setDraft(setup);
			setQrReady(true);
		} catch (cause) {
			if (id === scanCounter.current) setError(cause);
		} finally {
			if (id === scanCounter.current) setScanning(false);
		}
	}

	function chooseMode(next: typeof mode) {
		if (mode === next) return;
		++scanCounter.current;
		setScanning(false);
		setQrReady(false);
		setDraft(initial);
		setError(undefined);
		setMode(next);
	}

	useEffect(
		() => () => {
			++scanCounter.current;
		},
		[]
	);

	async function submit(event: FormEvent) {
		event.preventDefault();
		if (mode === "qr" && !qrReady) return;
		setSaving(true);
		setError(undefined);
		try {
			await api("/items", "POST", draft);
			await onAdded();
		} catch (cause) {
			setError(cause);
			setSaving(false);
		}
	}

	return (
		<Modal
			title={t.addTitle}
			onClose={() => {
				if (!saving) onClose();
			}}
		>
			<form
				className="form-stack"
				onSubmit={submit}
				onPaste={event => {
					if (mode !== "qr" || saving) return;
					const image = Array.from(event.clipboardData.files).find(file => file.type.startsWith("image/"));
					if (image) {
						event.preventDefault();
						void scan(image);
					}
				}}
			>
				<div className="form-tabs">
					<button className="btn" type="button" disabled={saving} aria-pressed={mode === "qr"} onClick={() => chooseMode("qr")}>
						<QrCodeIcon size={21} />
						{t.scanQr}
					</button>
					<button className="btn" type="button" disabled={saving} aria-pressed={mode === "secret"} onClick={() => chooseMode("secret")}>
						<KeyIcon size={21} />
						{t.enterSecret}
					</button>
				</div>
				{mode === "qr" && (
					<label
						className="qr-drop"
						data-dragging={dragging}
						onDragOver={event => {
							event.preventDefault();
							if (!saving) setDragging(true);
						}}
						onDragLeave={() => setDragging(false)}
						onDrop={event => {
							event.preventDefault();
							setDragging(false);
							if (!saving) void scan(event.dataTransfer.files[0]);
						}}
					>
						{qrReady ? <CheckCircleIcon size={30} /> : <ImageIcon size={30} weight="duotone" />}
						<strong>{scanning ? t.scanning : qrReady ? t.qrRead : t.uploadQr}</strong>
						<span className="qr-hint">{qrReady ? t.changeQr : t.dragQr}</span>
						<input
							type="file"
							accept="image/*"
							aria-label={qrReady ? t.changeQr : t.uploadQr}
							disabled={saving}
							onChange={event => {
								void scan(event.target.files?.[0]);
								event.target.value = "";
							}}
						/>
					</label>
				)}
				{(mode === "secret" || qrReady) && (
					<>
						<label className="form-field">
							{t.serviceName}
							<input className="input" value={draft.name} placeholder={t.namePlaceholder} onChange={event => update("name", event.target.value)} maxLength={100} required />
						</label>
						<label className="form-field">
							{t.account}
							<input className="input" value={draft.account} onChange={event => update("account", event.target.value)} maxLength={150} />
						</label>
						{mode === "secret" && (
							<label className="form-field">
								{t.secret}
								<input
									className="input font-mono"
									type="password"
									value={draft.secret}
									onChange={event => update("secret", event.target.value)}
									maxLength={512}
									autoComplete="off"
									spellCheck={false}
									required
								/>
							</label>
						)}
						<details className="adjust-settings">
							<summary>{t.manualSettings}</summary>
							<div className="settings-fields">
								<label className="form-field">
									{t.algorithm}
									<select className="select" value={draft.algorithm} onChange={event => update("algorithm", event.target.value as Algorithm)}>
										{algorithms.map(value => (
											<option key={value}>{value}</option>
										))}
									</select>
								</label>
								<label className="form-field">
									{t.digits}
									<select className="select" value={draft.digits} onChange={event => update("digits", event.target.value === "8" ? 8 : 6)}>
										<option>6</option>
										<option>8</option>
									</select>
								</label>
								<label className="form-field">
									{t.period}
									<input
										className="input"
										type="number"
										min="1"
										max="300"
										value={Number.isNaN(draft.period) ? "" : draft.period}
										required
										onChange={event => update("period", event.target.valueAsNumber)}
									/>
								</label>
							</div>
						</details>
					</>
				)}
				{Boolean(error) && (
					<div className="error-message" role="alert">
						{localizedError(t, error)}
					</div>
				)}
				<details className="guide-details">
					<summary>{t.guide}</summary>
					<GoogleHelp setup />
				</details>
				<div className="form-actions">
					<button className="btn btn-ghost" type="button" onClick={onClose} disabled={saving}>
						{t.cancel}
					</button>
					<button className="btn btn-primary" type="submit" disabled={saving || (mode === "qr" && !qrReady)}>
						{saving ? t.loading : t.create}
					</button>
				</div>
			</form>
		</Modal>
	);
}
