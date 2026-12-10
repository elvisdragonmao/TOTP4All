# TOTP4All

Share live two-factor verification codes with a club or team. Import an authenticator setup QR screenshot, enter a Base32 key, or paste an `otpauth://totp/` setup link. Then add people to the allowlist or share a link.

- **Selected people** gives access to the owner and allowlist.
- **Anyone signed in with the link** requires a TOTP4All account.
- **Anyone with the link** opens the code without an account. Pick this setting only when everyone who may receive the link should have access.

An email grant matches an address verified by the signed-in provider. For Google, email grants use verified Gmail and Google Workspace addresses. Google-only grants require Google sign-in. GitHub username grants resolve to the account’s numeric ID when granted, so a rename cannot redirect access. Explicit grants appear in the recipient’s dashboard. Signed-in link recipients can save links to their dashboard. Replacing a link revokes the previous URL and any saved copies of that URL.

## Development

Requirements are Node.js 24.15+ and the pinned pnpm version in `package.json`.

```sh
pnpm install --frozen-lockfile
cp .dev.vars.example .dev.vars
openssl rand -base64 32
pnpm db:migrate:local
pnpm dev
```

Put the generated key in `TOTP_ENCRYPTION_KEY` in `.dev.vars`. Open <http://localhost:8787>. To enable sign-in, supply the corresponding client ID and secret in the same file. The UI only offers configured providers. Register these callback URLs for local use.

- Google Web application OAuth client — `http://localhost:8787/api/auth/google/callback`
- GitHub OAuth App — `http://localhost:8787/api/auth/github/callback`

Use a separate GitHub OAuth App for local development so its callback can point to localhost.

```sh
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

The build generates static HTML for the English, Traditional Chinese, and Simplified Chinese home and privacy pages. It also generates `sitemap.xml` and `robots.txt`. Set the public origin in `scripts/prerender.tsx` when deploying to a different domain.

## Cloudflare Workers

`wrangler.jsonc` defines the Worker, static assets, and D1 binding. For a new instance, create a D1 database and replace the database ID, custom domain and `APP_ORIGIN` in that file.

```sh
pnpm exec wrangler d1 create totp4all
pnpm db:migrate:remote
pnpm deploy
```

Configure your custom domain in Workers & Pages. Register the provider callbacks using the production origin and the same paths as local development. The production origin for this repository is `https://totp.emtech.cc`.

Set these Worker secrets using `pnpm exec wrangler secret put NAME` or the Cloudflare dashboard.

| Name                                       | Value                                           |
| ------------------------------------------ | ----------------------------------------------- |
| `APP_ORIGIN`                               | Canonical HTTPS origin without a trailing slash |
| `TOTP_ENCRYPTION_KEY`                      | Persistent random 32-byte key encoded in Base64 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Web application OAuth credentials        |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub OAuth App credentials                    |

Keep a protected backup of the encryption key with the D1 backup. Entries already stored in D1 need the original key. The old Express JSON store has no automatic migration. For an existing account, re-enroll its authenticator or add a trusted setup key through the dashboard.

QR recognition runs entirely in the browser. The Worker encrypts setup secrets and share tokens with AES-GCM, and returns only current verification codes to authorized viewers. Google and GitHub sign-in use OAuth authorization codes with state and PKCE. OAuth access tokens are used to resolve identity during sign-in.

Made by [Elvis Mao](https://github.com/elvisdragonmao). [Star TOTP4All on GitHub](https://github.com/elvisdragonmao/TOTP4All) if it helps your team.

## Optional analytics

Set the public build variables in `.env.production.local` or in the deployment environment before running the production build. With no provider configured, the app sends no analytics.

| Variable                    | Purpose                                                               |
| --------------------------- | --------------------------------------------------------------------- |
| `VITE_ANALYTICS_DOMAIN`     | The hostname allowed to report pageviews, without its scheme or port. |
| `VITE_ANALYTICS_SCRIPT_URL` | The HTTPS URL of an Umami tracker or another analytics script.        |
| `VITE_UMAMI_WEBSITE_ID`     | The Umami site ID. Pair it with the tracker script URL.               |
| `VITE_GA_MEASUREMENT_ID`    | An optional Google Analytics measurement ID starting with `G-`.       |

The providers run in a sandboxed frame and receive public pageviews. A custom script can read the sanitized `window.analyticsPage` object in the frame. Do not put credentials in these variables.
