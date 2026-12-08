import { normalizeSecret } from "../shared/setup.ts";
import { accessOptions, algorithms, grantKinds, type Access, type Algorithm, type Grant, type Item, type Viewer } from "../shared/types.ts";
import { githubHeaders } from "./auth.ts";
import { decrypt, encrypt, encryptionKey, generateTotp, isToken, randomToken, tokenHash } from "./crypto.ts";
import { HttpError, json, normalizeEmail, trimField, validEmail, type Env } from "./http.ts";

interface ItemRow {
	id: string;
	name: string;
	account: string;
	access: Access;
	relation: Item["relation"];
	saved: number;
	cipher_secret: string;
	algorithm: Algorithm;
	digits: number;
	period: number;
}

interface SharedRow extends ItemRow {
	allowed: number;
}

// The same identity checks apply to direct grants, opening links, and saved links.
const grantMatch = `
  ((g.kind = 'email' OR (g.kind = 'google' AND u.provider = 'google'))
    AND g.target IN (SELECT value FROM json_each(u.emails)))
  OR (g.kind = 'github' AND u.provider = 'github' AND g.target = u.subject)
`;

const accessCte = `
  WITH matched_grants AS (
    SELECT DISTINCT g.item_id FROM grants g JOIN users u ON u.id = ?1 WHERE ${grantMatch}
  )
`;

function mustExist(rows: D1Result) {
	if (!rows.meta.changes) throw new HttpError(404, "not_found");
}

async function buildCodes(env: Env, rows: ItemRow[]) {
	const now = Date.now();
	if (!rows.length) return { now, items: [] as Item[] };

	const key = await encryptionKey(env.TOTP_ENCRYPTION_KEY);
	const items = await Promise.all(
		rows.map(async row => {
			const secret = await decrypt(key, row.cipher_secret, `secret:${row.id}`);
			const code = await generateTotp(secret, row.algorithm, row.digits, row.period, now);
			return {
				id: row.id,
				name: row.name,
				account: row.account,
				access: row.access,
				relation: row.relation,
				saved: row.saved === 1,
				period: row.period,
				...code
			};
		})
	);
	return { now, items };
}

export async function listItems(env: Env, viewer: Viewer) {
	const { results } = await env.DB.prepare(
		`
    ${accessCte}, candidates AS (
      SELECT id FROM items WHERE owner_id = ?1
      UNION SELECT item_id FROM matched_grants
      UNION SELECT s.item_id FROM saved_links s JOIN items i ON i.id = s.item_id AND i.link_hash = s.link_hash
        WHERE s.user_id = ?1 AND i.access IN ('authenticated', 'public')
    )
    SELECT i.id, i.name, i.account, i.access, i.cipher_secret, i.algorithm, i.digits, i.period,
      (s.item_id IS NOT NULL) AS saved,
      CASE WHEN i.owner_id = ?1 THEN 'owner' WHEN m.item_id IS NOT NULL THEN 'granted' ELSE 'saved' END AS relation
    FROM candidates c JOIN items i ON i.id = c.id
    LEFT JOIN matched_grants m ON m.item_id = i.id
    LEFT JOIN saved_links s ON s.user_id = ?1 AND s.item_id = i.id AND s.link_hash = i.link_hash
    ORDER BY i.created_at DESC, i.id
  `
	)
		.bind(viewer.id)
		.all<ItemRow>();
	return json(await buildCodes(env, results));
}

async function createLink(key: CryptoKey, id: string) {
	const token = randomToken();
	const [hash, encrypted] = await Promise.all([tokenHash(token), encrypt(key, token, `link:${id}`)]);
	return { token, hash, encrypted };
}

export async function createItem(env: Env, viewer: Viewer, payload: Record<string, unknown>) {
	const name = trimField(payload.name, 100);
	const account = trimField(payload.account ?? "", 150, true);
	const algorithm = algorithms.find(option => option === payload.algorithm);
	const { digits, period } = payload;
	if (!algorithm || (digits !== 6 && digits !== 8) || typeof period !== "number" || !Number.isInteger(period) || period < 1 || period > 300) {
		throw new HttpError(400, "invalid_input");
	}

	let secret: string;
	try {
		secret = normalizeSecret(trimField(payload.secret, 512));
	} catch {
		throw new HttpError(400, "invalid_secret");
	}

	const key = await encryptionKey(env.TOTP_ENCRYPTION_KEY);
	const id = crypto.randomUUID();
	const [cipher, link] = await Promise.all([encrypt(key, secret, `secret:${id}`), createLink(key, id)]);
	await env.DB.prepare(
		`
    INSERT INTO items (id, owner_id, name, account, cipher_secret, algorithm, digits, period, link_hash, cipher_link, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
	)
		.bind(id, viewer.id, name, account, cipher, algorithm, digits, period, link.hash, link.encrypted, Date.now())
		.run();
	return json({ id }, 201);
}

export async function updateItem(env: Env, viewer: Viewer, id: string, payload: Record<string, unknown>) {
	const name = trimField(payload.name, 100);
	const account = trimField(payload.account, 150, true);
	const access = accessOptions.find(option => option === payload.access);
	if (!access) throw new HttpError(400, "invalid_input");

	mustExist(await env.DB.prepare("UPDATE items SET name = ?, account = ?, access = ? WHERE id = ? AND owner_id = ?").bind(name, account, access, id, viewer.id).run());
	return json({ id });
}

export async function deleteItem(env: Env, viewer: Viewer, id: string) {
	mustExist(await env.DB.prepare("DELETE FROM items WHERE id = ? AND owner_id = ?").bind(id, viewer.id).run());
	return json({ id });
}

export async function getSharing(env: Env, viewer: Viewer, id: string) {
	const [item, grants] = await env.DB.batch<{ cipher_link: string } | Grant>([
		env.DB.prepare("SELECT cipher_link FROM items WHERE id = ? AND owner_id = ?").bind(id, viewer.id),
		env.DB.prepare("SELECT g.id, g.kind, g.label FROM grants g JOIN items i ON i.id = g.item_id WHERE i.id = ? AND i.owner_id = ? ORDER BY g.kind, g.label").bind(id, viewer.id)
	]);
	const link = (item.results[0] as { cipher_link: string } | undefined)?.cipher_link;
	if (!link) throw new HttpError(404, "not_found");

	return json({
		link: await decrypt(await encryptionKey(env.TOTP_ENCRYPTION_KEY), link, `link:${id}`),
		grants: grants.results
	});
}

export async function rotateLink(env: Env, viewer: Viewer, id: string) {
	const link = await createLink(await encryptionKey(env.TOTP_ENCRYPTION_KEY), id);
	const [updated] = await env.DB.batch([
		env.DB.prepare("UPDATE items SET link_hash = ?, cipher_link = ? WHERE id = ? AND owner_id = ?").bind(link.hash, link.encrypted, id, viewer.id),
		env.DB.prepare("DELETE FROM saved_links WHERE item_id IN (SELECT id FROM items WHERE id = ? AND owner_id = ?)").bind(id, viewer.id)
	]);
	mustExist(updated);
	return json({ link: link.token });
}

async function githubTarget(value: string) {
	const username = value.replace(/^@/, "").toLowerCase();
	if (!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/.test(username)) throw new HttpError(400, "invalid_github");
	const response = await fetch("https://api.github.com/users/" + username, { headers: githubHeaders(), redirect: "manual" });
	if (response.status === 404 || (response.status >= 300 && response.status < 400)) throw new HttpError(400, "unknown_github");
	if (!response.ok) throw new HttpError(502, "github_unavailable");
	const profile = await response.json<{ id: number; login: string; type: string }>();
	if (!Number.isSafeInteger(profile.id) || profile.type !== "User" || profile.login.toLowerCase() !== username) {
		throw new HttpError(400, "unknown_github");
	}
	return { target: String(profile.id), label: "@" + profile.login };
}

export async function addGrant(env: Env, viewer: Viewer, id: string, payload: Record<string, unknown>) {
	const kind = grantKinds.find(option => option === payload.kind);
	if (!kind) throw new HttpError(400, "invalid_input");
	const value = trimField(payload.value, 254);

	if (!(await env.DB.prepare("SELECT id FROM items WHERE id = ? AND owner_id = ?").bind(id, viewer.id).first())) throw new HttpError(404, "not_found");

	let target = normalizeEmail(value);
	let label = target;
	if (kind === "github") {
		({ target, label } = await githubTarget(value));
	} else if (!validEmail(target)) {
		throw new HttpError(400, "invalid_email");
	}

	const grant = await env.DB.prepare(
		`
    INSERT INTO grants (id, item_id, kind, target, label)
    SELECT ?, id, ?, ?, ? FROM items WHERE id = ? AND owner_id = ?
    ON CONFLICT (item_id, kind, target) DO UPDATE SET label = excluded.label
    RETURNING id, kind, label
  `
	)
		.bind(crypto.randomUUID(), kind, target, label, id, viewer.id)
		.first<Grant>();
	if (!grant) throw new HttpError(404, "not_found");
	return json(grant, 201);
}

export async function removeGrant(env: Env, viewer: Viewer, id: string, grantId: string) {
	mustExist(await env.DB.prepare("DELETE FROM grants WHERE id = ? AND item_id IN (SELECT id FROM items WHERE id = ? AND owner_id = ?)").bind(grantId, id, viewer.id).run());
	return json({ id: grantId });
}

async function shareRecord(env: Env, viewer: Viewer | null, token: unknown) {
	if (!isToken(token)) throw new HttpError(404, "not_found");
	const hash = await tokenHash(token);
	const row = await env.DB.prepare(
		`
    ${accessCte}
    SELECT i.id, i.name, i.account, i.access, i.cipher_secret, i.algorithm, i.digits, i.period,
      (s.item_id IS NOT NULL) AS saved,
      CASE WHEN i.owner_id = ?1 THEN 'owner' WHEN m.item_id IS NOT NULL THEN 'granted' ELSE 'saved' END AS relation,
      (i.access = 'public' OR i.owner_id IS ?1 OR m.item_id IS NOT NULL OR (i.access = 'authenticated' AND ?1 IS NOT NULL)) AS allowed
    FROM items i
    LEFT JOIN matched_grants m ON m.item_id = i.id
    LEFT JOIN saved_links s ON s.user_id = ?1 AND s.item_id = i.id AND s.link_hash = i.link_hash
    WHERE i.link_hash = ?2
  `
	)
		.bind(viewer?.id ?? null, hash)
		.first<SharedRow>();

	if (!row) throw new HttpError(404, "not_found");
	if (!row.allowed) throw new HttpError(viewer ? 404 : 401, viewer ? "not_found" : "sign_in");
	return { row, hash };
}

export async function getShared(env: Env, viewer: Viewer | null, token: unknown) {
	const { row } = await shareRecord(env, viewer, token);
	const { items, now } = await buildCodes(env, [row]);
	return json({ now, item: items[0] });
}

export async function saveShared(env: Env, viewer: Viewer, token: unknown) {
	const { row, hash } = await shareRecord(env, viewer, token);
	if (row.relation === "owner") throw new HttpError(400, "invalid_input");
	mustExist(
		await env.DB.prepare(
			`
    INSERT INTO saved_links (user_id, item_id, link_hash)
    SELECT ?, id, link_hash FROM items WHERE id = ? AND link_hash = ?
    ON CONFLICT (user_id, item_id) DO UPDATE SET link_hash = excluded.link_hash
  `
		)
			.bind(viewer.id, row.id, hash)
			.run()
	);
	return json({ id: row.id });
}

export async function forgetShared(env: Env, viewer: Viewer, id: string) {
	await env.DB.prepare("DELETE FROM saved_links WHERE user_id = ? AND item_id = ?").bind(viewer.id, id).run();
	return json({ id });
}
