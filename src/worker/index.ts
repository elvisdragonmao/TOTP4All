import { findPublicRoute, publicPath, resolveLocale } from "../shared/site.ts";
import { beginAuth, completeAuth, enabledProviders, getViewer, signOut } from "./auth.ts";
import { appOrigin, HttpError, json, readJson, type Env } from "./http.ts";
import { addGrant, createItem, deleteItem, forgetShared, getShared, getSharing, listItems, removeGrant, rotateLink, saveShared, updateItem } from "./items.ts";

async function handleApi(request: Request, env: Env, url: URL) {
	const { pathname } = url;
	const { method } = request;
	const origin = appOrigin(url, env);
	if (!["GET", "POST", "PATCH", "DELETE"].includes(method)) throw new HttpError(405, "invalid_input");
	if (method !== "GET" && request.headers.get("Origin") !== origin) throw new HttpError(403, "invalid_origin");

	const oauth = /^\/api\/auth\/(google|github)(\/callback)?$/.exec(pathname);
	if (method === "GET" && oauth) {
		const provider = oauth[1] === "google" ? "google" : "github";
		return oauth[2] ? completeAuth(request, env, url, origin, provider) : beginAuth(env, url, origin, provider);
	}
	if (method === "POST" && pathname === "/api/logout") return signOut(request, env, origin);

	const viewer = await getViewer(request, env, origin);
	if (method === "GET" && pathname === "/api/session") return json({ user: viewer, providers: enabledProviders(env) });
	if (method === "POST" && pathname === "/api/shared") return getShared(env, viewer, (await readJson(request)).token);

	if (!viewer) throw new HttpError(401, "sign_in");
	if (method === "POST" && pathname === "/api/shared/save") return saveShared(env, viewer, (await readJson(request)).token);
	if (pathname === "/api/items") {
		if (method === "GET") return listItems(env, viewer);
		if (method === "POST") return createItem(env, viewer, await readJson(request));
	}

	const item = /^\/api\/items\/([0-9a-f-]{36})(?:\/(sharing|rotate-link|saved|grants)(?:\/([0-9a-f-]{36}))?)?$/.exec(pathname);
	if (item) {
		const [, id, action, grant] = item;
		if (!action && method === "PATCH") return updateItem(env, viewer, id, await readJson(request));
		if (!action && method === "DELETE") return deleteItem(env, viewer, id);
		if (!grant && action === "sharing" && method === "GET") return getSharing(env, viewer, id);
		if (!grant && action === "rotate-link" && method === "POST") return rotateLink(env, viewer, id);
		if (!grant && action === "saved" && method === "DELETE") return forgetShared(env, viewer, id);
		if (!grant && action === "grants" && method === "POST") return addGrant(env, viewer, id, await readJson(request));
		if (grant && action === "grants" && method === "DELETE") return removeGrant(env, viewer, id, grant);
	}
	throw new HttpError(404, "not_found");
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		try {
			const url = new URL(request.url);
			if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return await handleApi(request, env, url);

			const legacyLocale = url.searchParams.get("lang");
			if (legacyLocale !== null && (request.method === "GET" || request.method === "HEAD")) {
				const route = findPublicRoute(url.pathname);
				if (route?.locale === "en") {
					url.pathname = publicPath(route.page, resolveLocale(legacyLocale));
					url.searchParams.delete("lang");
					return new Response(null, { status: 308, headers: { Location: url.pathname + url.search } });
				}
			}
			return await env.ASSETS.fetch(request);
		} catch (error) {
			if (error instanceof HttpError) return json({ error: error.code }, error.status);
			console.error("TOTP4All request failed", error instanceof Error ? error.name : "Error");
			return json({ error: "server_error" }, 500);
		}
	}
};
