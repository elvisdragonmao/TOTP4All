import assert from "node:assert/strict";
import test from "node:test";
import { normalizeSecret, readOtpUri } from "../src/shared/setup.ts";
import type { Algorithm } from "../src/shared/types.ts";
import { decrypt, encrypt, encryptionKey, generateTotp, randomToken, tokenHash } from "../src/worker/crypto.ts";

const vectors = [
	[59, "94287082", "46119246", "90693936"],
	[1111111109, "07081804", "68084774", "25091201"],
	[1111111111, "14050471", "67062674", "99943326"],
	[1234567890, "89005924", "91819424", "93441116"],
	[2000000000, "69279037", "90698825", "38618901"],
	[20000000000, "65353130", "77737706", "47863826"]
] as const;

const seeds: Record<Algorithm, string> = {
	SHA1: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
	SHA256: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZA",
	SHA512: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNA"
};

test("matches RFC 6238 for each supported HMAC algorithm", async () => {
	const algorithms = ["SHA1", "SHA256", "SHA512"] as const;
	for (const [time, ...expected] of vectors) {
		for (const [index, algorithm] of algorithms.entries()) {
			const result = await generateTotp(seeds[algorithm], algorithm, 8, 30, time * 1000);
			assert.equal(result.code, expected[index]);
			assert.equal(result.validUntil, (Math.floor(time / 30) + 1) * 30_000);
		}
	}
});

test("uses the next code exactly at the time boundary and keeps leading zeros", async () => {
	const before = await generateTotp(seeds.SHA1, "SHA1", 6, 30, 59_999);
	const after = await generateTotp(seeds.SHA1, "SHA1", 6, 30, 60_000);
	assert.deepEqual(before, { code: "287082", validUntil: 60_000 });
	assert.deepEqual(after, { code: "359152", validUntil: 90_000 });
	assert.equal((await generateTotp(seeds.SHA1, "SHA1", 8, 30, 1111111109000)).code, "07081804");
});

test("reads standard QR metadata and validates input secrets", () => {
	const setup = readOtpUri("otpauth://totp/Example%3Ateam%40example.org?secret=jbsw-y3dp-ehpk-3pxp&issuer=Example&algorithm=sha256&digits=8&period=45");
	assert.deepEqual(setup, { name: "Example", account: "team@example.org", secret: "JBSWY3DPEHPK3PXP", algorithm: "SHA256", digits: 8, period: 45 });
	assert.deepEqual(readOtpUri("  otpauth://totp/Google%3Aclub%40example.org?secret=jbswy3dpehpk3pxp&issuer=Google\n"), {
		name: "Google",
		account: "club@example.org",
		secret: "JBSWY3DPEHPK3PXP",
		algorithm: "SHA1",
		digits: 6,
		period: 30
	});
	assert.equal(normalizeSecret("nbsw y3dp ehpk 3pxp my======"), "NBSWY3DPEHPK3PXPMY");
	assert.throws(() => normalizeSecret("JBSWY3DPEHPK3PXPMZ"), /invalid_secret/);
	assert.throws(() => normalizeSecret("JBSWY3DPEHPK3PXP="), /invalid_secret/);
	assert.throws(() => readOtpUri("otpauth://hotp/test?secret=JBSWY3DPEHPK3PXP"), /invalid_qr/);
	assert.throws(() => readOtpUri("otpauth://totp/test?secret=JBSWY3DPEHPK3PXP&period=1e2"), /invalid_qr/);
	assert.throws(() => readOtpUri("otpauth://totp/%FF?secret=JBSWY3DPEHPK3PXP"), /invalid_qr/);
	assert.throws(() => readOtpUri("otpauth-migration://offline?data=test"), /export_qr/);
});

test("encrypted records reject swapping ciphertext between items or fields", async () => {
	const key = await encryptionKey(randomToken());
	const secret = seeds.SHA1;
	const first = await encrypt(key, secret, "secret:example");
	assert.notEqual(first, await encrypt(key, secret, "secret:example"));
	assert.equal(await decrypt(key, first, "secret:example"), secret);
	await assert.rejects(decrypt(key, first, "secret:another"));
	await assert.rejects(decrypt(key, first, "link:example"));
	assert.equal((await tokenHash(randomToken())).length, 43);
});
