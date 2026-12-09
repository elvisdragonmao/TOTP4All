import { ArrowDownIcon } from "@phosphor-icons/react/ArrowDown";
import { ArrowRightIcon } from "@phosphor-icons/react/ArrowRight";
import { CaretDownIcon } from "@phosphor-icons/react/CaretDown";
import { ClockIcon } from "@phosphor-icons/react/Clock";
import { CopyIcon } from "@phosphor-icons/react/Copy";
import { KeyholeIcon } from "@phosphor-icons/react/Keyhole";
import { QrCodeIcon } from "@phosphor-icons/react/QrCode";
import { ShieldCheckIcon } from "@phosphor-icons/react/ShieldCheck";
import { UsersThreeIcon } from "@phosphor-icons/react/UsersThree";
import { dashboardPath } from "../shared/site.ts";
import { GoogleHelp } from "./common.tsx";
import { useI18n } from "./i18n.ts";

export function Home({ signedIn }: { signedIn: boolean }) {
	const { locale, t } = useI18n();
	const steps = [
		{ icon: QrCodeIcon, title: t.stepSetup, description: t.stepSetupBody },
		{ icon: UsersThreeIcon, title: t.stepShare, description: t.stepShareBody },
		{ icon: KeyholeIcon, title: t.stepUse, description: t.stepUseBody }
	];
	return (
		<main id="content" className="home">
			<section className="shell landing-hero">
				<div className="landing-copy">
					<h1>
						{t.headline}
						<br />
						<span>{t.headlineAccent}</span>
					</h1>
					<p>{t.heroBody}</p>
					<div className="hero-actions">
						<a className="btn btn-primary btn-lg" href={dashboardPath(locale)}>
							{signedIn ? t.dashboard : t.getStarted}
							<ArrowRightIcon size={21} weight="bold" />
						</a>
						<a className="btn btn-ghost btn-lg" href="#guide">
							{t.guide}
							<ArrowDownIcon size={18} />
						</a>
					</div>
				</div>
				<div className="hero-preview">
					<section className="preview-window" aria-label={t.preview}>
						<div className="preview-top">
							<ShieldCheckIcon size={23} weight="duotone" />
							<span>{t.exampleShared}</span>
						</div>
						<div className="preview-content">
							<div className="preview-identity">
								<div className="service-mark">
									<KeyholeIcon size={26} weight="duotone" />
								</div>
								<div>
									<p>{t.exampleName}</p>
									<span>{t.exampleAccount}</span>
								</div>
							</div>
							<div className="preview-code">
								<span className="code-digits" aria-label={t.verificationCode + " 482 706"}>
									482<span>706</span>
								</span>
								<span className="preview-copy" aria-hidden>
									<CopyIcon size={20} />
								</span>
							</div>
							<div className="countdown-track" aria-hidden>
								<span className="preview-progress" />
							</div>
							<div className="preview-meta">
								<span>
									<ClockIcon size={16} />
									{t.exampleTime}
								</span>
								<span>
									<UsersThreeIcon size={17} />
									{t.membersOnly}
								</span>
							</div>
						</div>
					</section>
				</div>
			</section>
			<section className="guide-section" id="guide">
				<div className="shell">
					<h2>{t.howTitle}</h2>
					<div className="steps-grid">
						{steps.map(({ icon: Icon, title, description }) => (
							<article className="step" key={title}>
								<Icon size={30} weight="duotone" />
								<h3>{title}</h3>
								<p>{description}</p>
							</article>
						))}
					</div>
					<details className="guide-details">
						<summary>
							<span>{t.googleGuide}</span>
							<CaretDownIcon size={19} />
						</summary>
						<GoogleHelp />
					</details>
				</div>
			</section>
		</main>
	);
}
