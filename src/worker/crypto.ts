import { decodeBase32 } from "../shared/setup.ts";
import type { Algorithm } from "../shared/types.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const hashes = { SHA1: "SHA-1", SHA256: "SHA-256", SHA512: "SHA-512" } satisfies Record<Algorithm, string>;

export function base64url(bytes: Uint8Array) {
	return btoa(String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(/=+$/, "");
}

export function fromBase64(value: string) {
	return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), character => character.charCodeAt(0));
}

export function randomToken() {
	return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export function isToken(value: unknown): value is string {
	return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export async function tokenHash(value: string) {
	return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}

export async function encryptionKey(value: string | undefined) {
	const bytes = fromBase64(value?.trim() ?? "");
	if (bytes.length !== 32) throw new Error("Invalid encryption key configuration");
	return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encrypt(key: CryptoKey, value: string, context: string) {
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(context) }, key, encoder.encode(value));
	return `v1.${base64url(iv)}.${base64url(new Uint8Array(encrypted))}`;
}

export async function decrypt(key: CryptoKey, value: string, context: string) {
	const [version, iv, encrypted] = value.split(".");
	if (version !== "v1" || !iv || !encrypted) throw new Error("Invalid encrypted value");
	const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(iv), additionalData: encoder.encode(context) }, key, fromBase64(encrypted));
	return decoder.decode(bytes);
}

export async function generateTotp(secret: string, algorithm: Algorithm, digits: number, period: number, now: number) {
	const interval = period * 1000;
	const counter = new DataView(new ArrayBuffer(8));
	counter.setBigUint64(0, BigInt(Math.floor(now / interval)));

	const key = await crypto.subtle.importKey("raw", decodeBase32(secret), { name: "HMAC", hash: hashes[algorithm] }, false, ["sign"]);
	const digest = new DataView(await crypto.subtle.sign("HMAC", key, counter.buffer));
	const offset = digest.getUint8(digest.byteLength - 1) & 15;
	const number = digest.getUint32(offset) & 0x7fffffff;

	return {
		code: (number % 10 ** digits).toString().padStart(digits, "0"),
		validUntil: (Math.floor(now / interval) + 1) * interval
	};
}
