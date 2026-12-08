import { Google } from "arctic";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Provider, Viewer } from "../shared/types.ts";
import { isToken, randomToken, tokenHash } from "./crypto.ts";
import { cookie, HttpError, normalizeEmail, readCookie, redirect, sessionCookieName, validEmail, type Env } from "./http.ts";

const providers = ["google", "github"] as const;
const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const oauthLifetime = 600;
const sessionLifetime = 7 * 24 * 60 * 60;

interface Identity {
	subject: string;
	name: string;
	account: string;
	emails: string[];
}

interface Flow {
	verifier: string;
	nonce: string;
	return_to: string;
}

function credentials(env: Env, provider: Provider) {
	const id = provider === "google" ? env.GOOGLE_CLIENT_ID : env.GITHUB_CLIENT_ID;
	const secret = provider === "google" ? env.GOOGLE_CLIENT_SECRET : env.GITHUB_CLIENT_SECRET;
	return id && secret ? { id, secret } : null;
}

export function enabledProviders(env: Env) {
	return providers.filter(provider => credentials(env, provider) !== null);
}

function oauthCookieName(origin: string, provider: Provider) {
	return `${origin.startsWith("https:") ? "__Host-" : ""}totp_oauth_${provider}`;
}

export async function getViewer(request: Request, env: Env, origin: string) {
	const token = readCookie(request, sessionCookieName(origin));
	if (!isToken(token)) return null;
	return env.DB.prepare(
		`SELECT u.id, u.provider, u.display_name AS name, u.account_label AS account
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?`
	)
		.bind(await tokenHash(token), Date.now())
		.first<Viewer>();
}

export async function signOut(request: Request, env: Env, origin: string) {
	const name = sessionCookieName(origin);
	const token = readCookie(request, name);
	if (isToken(token))
		await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
			.bind(await tokenHash(token))
			.run();

	const response = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
	response.headers.set("Set-Cookie", cookie(origin, name, "", 0));
	return response;
}

export async function beginAuth(env: Env, url: URL, origin: string, provider: Provider) {
	const config = credentials(env, provider);
	if (!config) throw new HttpError(503, "provider_unavailable");

	const state = randomToken();
	const verifier = randomToken();
	const nonce = randomToken();
	const now = Date.now();
	const returnTo = url.searchParams.get("return") === "/share" ? "/share" : "/app";
	const callback = `${origin}/api/auth/${provider}/callback`;
	let authorize: URL;
	if (provider === "google") {
		const client = new Google(config.id, config.secret, callback);
		authorize = client.createAuthorizationURL(state, verifier, ["openid", "email", "profile"]);
		authorize.searchParams.set("nonce", nonce);
		authorize.searchParams.set("prompt", "select_account");
	} else {
		authorize = new URL("https://github.com/login/oauth/authorize");
		authorize.search = new URLSearchParams({
			client_id: config.id,
			redirect_uri: callback,
			scope: "read:user user:email",
			state,
			code_challenge: await tokenHash(verifier),
			code_challenge_method: "S256",
			prompt: "select_account"
		}).toString();
	}

	await env.DB.batch([
		env.DB.prepare("DELETE FROM oauth_flows WHERE expires_at <= ?").bind(now),
		env.DB.prepare("INSERT INTO oauth_flows (state_hash, provider, verifier, nonce, return_to, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(
			await tokenHash(state),
			provider,
			verifier,
			nonce,
			returnTo,
			now + oauthLifetime * 1000
		)
	]);

	return redirect(authorize.href, [cookie(origin, oauthCookieName(origin, provider), state, oauthLifetime)]);
}

async function googleIdentity(config: { id: string; secret: string }, callback: string, code: string, flow: Flow): Promise<Identity> {
	const client = new Google(config.id, config.secret, callback);
	const tokens = await client.validateAuthorizationCode(code, flow.verifier);
	const { payload } = await jwtVerify(tokens.idToken(), googleKeys, {
		issuer: ["https://accounts.google.com", "accounts.google.com"],
		audience: config.id,
		algorithms: ["RS256"],
		requiredClaims: ["sub", "exp", "iat", "nonce"]
	});

	if (!payload.sub || payload.nonce !== flow.nonce || (payload.azp && payload.azp !== config.id)) throw new Error("Invalid Google identity");
	const email = typeof payload.email === "string" ? normalizeEmail(payload.email) : "";
	const authoritative = email.endsWith("@gmail.com") || (typeof payload.hd === "string" && Boolean(payload.hd));
	return {
		subject: payload.sub,
		name: typeof payload.name === "string" ? payload.name : email || "Google",
		account: email,
		emails: payload.email_verified === true && authoritative && validEmail(email) ? [email] : []
	};
}

export function githubHeaders(accessToken?: string) {
	const headers = new Headers({ Accept: "application/vnd.github+json", "User-Agent": "TOTP4All" });
	if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
	return headers;
}

async function githubIdentity(config: { id: string; secret: string }, callback: string, code: string, flow: Flow): Promise<Identity> {
	const exchange = await fetch("https://github.com/login/oauth/access_token", {
		method: "POST",
		headers: { Accept: "application/json" },
		body: new URLSearchParams({ client_id: config.id, client_secret: config.secret, redirect_uri: callback, code, code_verifier: flow.verifier }),
		redirect: "error"
	});
	const token = await exchange.json<{ access_token?: string }>();
	if (!exchange.ok || !token.access_token) throw new Error("GitHub exchange failed");

	const headers = githubHeaders(token.access_token);
	const [profileResponse, emailsResponse] = await Promise.all([
		fetch("https://api.github.com/user", { headers, redirect: "error" }),
		fetch("https://api.github.com/user/emails?per_page=100", { headers, redirect: "error" })
	]);
	if (!profileResponse.ok || !emailsResponse.ok) throw new Error("GitHub identity unavailable");

	const profile = await profileResponse.json<{ id: number; login: string; name?: string }>();
	const addresses = await emailsResponse.json<{ email: string; verified: boolean }[]>();
	if (!Number.isSafeInteger(profile.id) || typeof profile.login !== "string") throw new Error("Invalid GitHub identity");

	return {
		subject: String(profile.id),
		name: profile.name || profile.login,
		account: "@" + profile.login,
		emails: [
			...new Set(
				addresses
					.filter(address => address.verified === true)
					.map(address => normalizeEmail(address.email))
					.filter(validEmail)
			)
		]
	};
}

export async function completeAuth(request: Request, env: Env, url: URL, origin: string, provider: Provider) {
	const name = oauthCookieName(origin, provider);
	const state = url.searchParams.get("state");
	const code = url.searchParams.get("code");
	const cookies = [cookie(origin, name, "", 0)];
	const config = credentials(env, provider);
	if (!config || !isToken(state) || state !== readCookie(request, name)) return redirect("/app?auth=failed");
	let returnTo = "/app";

	try {
		const now = Date.now();
		const flow = await env.DB.prepare("DELETE FROM oauth_flows WHERE state_hash = ? AND provider = ? AND expires_at > ? RETURNING verifier, nonce, return_to")
			.bind(await tokenHash(state), provider, now)
			.first<Flow>();
		if (!flow) return redirect("/app?auth=failed", cookies);
		returnTo = flow.return_to === "/share" ? "/share" : "/app";
		if (!code || code.length > 2048 || url.searchParams.has("error")) return redirect(returnTo + "?auth=failed", cookies);

		const callback = `${origin}/api/auth/${provider}/callback`;
		const identity = await (provider === "google" ? googleIdentity(config, callback, code, flow) : githubIdentity(config, callback, code, flow));
		const session = randomToken();
		const previousSession = readCookie(request, sessionCookieName(origin));
		const commands = [
			env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
			env.DB.prepare(
				`INSERT INTO users (id, provider, subject, display_name, account_label, emails)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (provider, subject) DO UPDATE SET display_name = excluded.display_name, account_label = excluded.account_label, emails = excluded.emails`
			).bind(crypto.randomUUID(), provider, identity.subject, identity.name.slice(0, 120), identity.account.slice(0, 254), JSON.stringify(identity.emails)),
			env.DB.prepare(
				`INSERT INTO sessions (token_hash, user_id, expires_at)
        SELECT ?, id, ? FROM users WHERE provider = ? AND subject = ?`
			).bind(await tokenHash(session), now + sessionLifetime * 1000, provider, identity.subject)
		];
		if (isToken(previousSession)) commands.push(env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await tokenHash(previousSession)));
		await env.DB.batch(commands);

		cookies.push(cookie(origin, sessionCookieName(origin), session, sessionLifetime));
		return redirect(returnTo === "/share" ? "/share?auth=done" : returnTo, cookies);
	} catch (error) {
		console.error("OAuth callback failed", provider, error instanceof Error ? error.name : "Error");
		return redirect(returnTo + "?auth=failed", cookies);
	}
}
