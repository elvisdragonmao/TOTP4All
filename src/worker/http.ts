export interface Env {
	ASSETS: Fetcher;
	DB: D1Database;
	APP_ORIGIN?: string;
	TOTP_ENCRYPTION_KEY?: string;
	GOOGLE_CLIENT_ID?: string;
	GOOGLE_CLIENT_SECRET?: string;
	GITHUB_CLIENT_ID?: string;
	GITHUB_CLIENT_SECRET?: string;
}

export class HttpError extends Error {
	constructor(
		public status: number,
		public code: string
	) {
		super(code);
	}
}

const headers = {
	"Cache-Control": "no-store",
	"Referrer-Policy": "no-referrer",
	"X-Content-Type-Options": "nosniff",
	"X-Robots-Tag": "noindex, nofollow"
};

export function json(body: unknown, status = 200) {
	return Response.json(body, { status, headers });
}

export function redirect(to: string, cookies: string[] = []) {
	const response = new Response(null, { status: 303, headers: { ...headers, Location: to } });
	for (const cookie of cookies) response.headers.append("Set-Cookie", cookie);
	return response;
}

export function appOrigin(url: URL, env: Env) {
	const configured = env.APP_ORIGIN?.trim();
	if (configured && configured !== url.origin) throw new HttpError(400, "invalid_origin");
	if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new HttpError(400, "invalid_origin");
	return url.origin;
}

export function readCookie(request: Request, name: string) {
	return request.headers
		.get("Cookie")
		?.split(";")
		.map(part => part.trim())
		.find(part => part.startsWith(name + "="))
		?.slice(name.length + 1);
}

export function cookie(origin: string, name: string, value: string, age: number, path = "/") {
	return `${name}=${value}; Path=${path}; Max-Age=${age}; HttpOnly; SameSite=Lax${origin.startsWith("https:") ? "; Secure" : ""}`;
}

export function sessionCookieName(origin: string) {
	return origin.startsWith("https:") ? "__Host-totp_session" : "totp_session";
}

export async function readJson(request: Request) {
	if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json" || !request.body) {
		throw new HttpError(415, "invalid_input");
	}

	const reader = request.body.getReader();
	const decoder = new TextDecoder();
	let payload = "";
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > 8192) {
			await reader.cancel();
			throw new HttpError(413, "invalid_input");
		}
		payload += decoder.decode(value, { stream: true });
	}

	try {
		const data: unknown = JSON.parse(payload + decoder.decode());
		if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
		return data as Record<string, unknown>;
	} catch {
		throw new HttpError(400, "invalid_input");
	}
}

export function trimField(value: unknown, max: number, optional = false) {
	if (typeof value !== "string") throw new HttpError(400, "invalid_input");
	const trimmed = value.trim();
	if (trimmed.length > max || (!optional && !trimmed)) throw new HttpError(400, "invalid_input");
	return trimmed;
}

export function normalizeEmail(value: string) {
	return value.trim().toLowerCase();
}

export function validEmail(value: string) {
	return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
