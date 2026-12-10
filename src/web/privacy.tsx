import { useI18n } from "./i18n.ts";

const sections = {
	en: [
		[
			"Sign-in",
			"TOTP4All uses your Google or GitHub account identifier, profile name and email information to sign you in and match sharing permissions. The app stores an account record and uses a browser cookie to keep you signed in. OAuth provider tokens are used during sign-in and are not saved to the database."
		],
		[
			"Verification codes",
			"QR images are read in your browser. The service stores your item name, optional account label, authenticator setup key and sharing settings in Cloudflare D1. Setup keys and link tokens are encrypted. The service generates live verification codes for people with access under the sharing settings you choose."
		],
		[
			"Your data",
			"You can remove people from an allowlist, replace a link or delete a code from your dashboard. Signing out ends your current session. For account deletion or questions about your data, contact"
		],
		["Website analytics", "When enabled, analytics counts visits to public information pages. It does not receive setup keys, verification codes, shared-link tokens, or account data."]
	],
	"zh-TW": [
		[
			"登入",
			"TOTP4All 使用 Google 或 GitHub 提供的帳號識別碼、顯示名稱及電子郵件資料，讓你登入並比對共用權限。服務會儲存帳號紀錄，並使用瀏覽器 Cookie 維持登入狀態。登入供應商的 OAuth 權杖只在登入時使用，服務不會將其存入資料庫。"
		],
		["驗證碼", "QR 碼圖片在你的瀏覽器中辨識。服務在 Cloudflare D1 儲存項目名稱、選填帳號、驗證器密鑰和共用設定。驗證器密鑰與連結權杖均會加密。服務依你的設定，為有權限的成員產生即時驗證碼。"],
		["你的資料", "你可以在管理面板移除白名單成員、更換連結或刪除驗證碼。登出會結束目前的登入工作階段。若要刪除帳號或詢問資料相關問題，請聯絡"],
		["網站分析", "啟用網站分析時，只計算公開資訊頁面的瀏覽量。分析服務不會收到驗證器密鑰、驗證碼、共用連結權杖或帳號資料。"]
	],
	"zh-CN": [
		[
			"登录",
			"TOTP4All 使用 Google 或 GitHub 提供的账号标识符、显示名称和电子邮件信息，让你登录并匹配共享权限。服务会保存账号记录，并使用浏览器 Cookie 保持登录状态。登录服务商的 OAuth 令牌仅在登录时使用，服务不会将其存入数据库。"
		],
		["验证码", "二维码图片在你的浏览器中识别。服务在 Cloudflare D1 保存项目名称、选填账号、验证器密钥和共享设置。验证器密钥与链接令牌均会加密。服务会按照你的设置，为有权限的成员生成实时验证码。"],
		["你的数据", "你可以在管理面板移除白名单成员、更换链接或删除验证码。退出登录会结束当前会话。若要删除账号或咨询数据相关问题，请联系"],
		["网站分析", "启用网站分析时，只统计公开信息页面的浏览量。分析服务不会收到验证器密钥、验证码、共享链接令牌或账号数据。"]
	]
};

export function Privacy() {
	const { locale, t } = useI18n();
	return (
		<main id="content" className="shell app-main">
			<article className="privacy-page">
				<h1>{t.privacy}</h1>
				{sections[locale].map(([title, body], index) => (
					<section key={title}>
						<h2>{title}</h2>
						<p>
							{body}
							{index === 2 && (
								<>
									{" "}
									<a className="inline-link" href="mailto:info@elvismao.com">
										info@elvismao.com
									</a>
									{locale === "en" ? "." : "。"}
								</>
							)}
						</p>
					</section>
				))}
			</article>
		</main>
	);
}
