import { algorithms, type TotpSetup } from "./types.ts";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const otpUriMaxLength = 4096;

export function decodeBase32(value: string) {
	const match = /^([A-Z2-7]+)(=*)$/.exec(value.toUpperCase().replace(/[\s-]/g, ""));
	if (!match) throw new Error("invalid_secret");

	const [, encoded, padding] = match;
	const length = Math.floor((encoded.length * 5) / 8);
	if (length < 10 || length > 128 || Math.ceil((length * 8) / 5) !== encoded.length) throw new Error("invalid_secret");
	if (padding && (padding.length > 6 || (encoded.length + padding.length) % 8 !== 0)) throw new Error("invalid_secret");

	const bytes = new Uint8Array(length);
	let buffer = 0;
	let bits = 0;
	let index = 0;
	for (const character of encoded) {
		buffer = (buffer << 5) | alphabet.indexOf(character);
		bits += 5;
		if (bits >= 8) {
			bits -= 8;
			bytes[index++] = buffer >> bits;
			buffer &= (1 << bits) - 1;
		}
	}
	if (buffer !== 0) throw new Error("invalid_secret");
	return bytes;
}

export function normalizeSecret(value: string) {
	const secret = value.toUpperCase().replace(/[\s=-]/g, "");
	decodeBase32(value);
	return secret;
}

export function readOtpUri(input: string): TotpSetup {
	if (input.length > otpUriMaxLength) throw new Error("invalid_qr");
	const url = URL.parse(input.trim());
	if (url?.protocol === "otpauth-migration:") throw new Error("export_qr");
	if (!url || url.protocol !== "otpauth:" || url.host !== "totp" || url.username || url.password || url.hash) throw new Error("invalid_qr");

	const params = url.searchParams;
	let label: string;
	try {
		label = decodeURIComponent(url.pathname.slice(1)).trim();
	} catch {
		throw new Error("invalid_qr");
	}
	const divider = label.indexOf(":");
	const issuer = (params.get("issuer") || (divider !== -1 ? label.slice(0, divider) : "")).trim();
	const account = (divider !== -1 ? label.slice(divider + 1) : label).trim();
	const rawAlgorithm = (params.get("algorithm") || "SHA1").toUpperCase();
	const algorithm = algorithms.find(value => value === rawAlgorithm);
	const rawDigits = params.get("digits") || "6";
	const rawPeriod = params.get("period") || "30";
	const period = Number(rawPeriod);
	if (!label || !algorithm || (rawDigits !== "6" && rawDigits !== "8") || !/^\d+$/.test(rawPeriod) || period < 1 || period > 300) {
		throw new Error("invalid_qr");
	}
	return {
		name: (issuer || account).slice(0, 100),
		account: issuer ? account.slice(0, 150) : "",
		secret: normalizeSecret(params.get("secret") ?? ""),
		algorithm,
		digits: rawDigits === "6" ? 6 : 8,
		period
	};
}
