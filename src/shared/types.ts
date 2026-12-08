export type Provider = "google" | "github";
export type Access = "restricted" | "authenticated" | "public";
export type GrantKind = "email" | Provider;
export type Algorithm = "SHA1" | "SHA256" | "SHA512";

export interface TotpSetup {
	name: string;
	account: string;
	secret: string;
	algorithm: Algorithm;
	digits: 6 | 8;
	period: number;
}

export interface Viewer {
	id: string;
	provider: Provider;
	name: string;
	account: string;
}

export interface Session {
	user: Viewer | null;
	providers: Provider[];
}

export interface Item {
	id: string;
	name: string;
	account: string;
	access: Access;
	relation: "owner" | "granted" | "saved";
	saved: boolean;
	code: string;
	period: number;
	validUntil: number;
}

export interface ItemCodes {
	now: number;
	items: Item[];
}

export interface SharedCode {
	now: number;
	item: Item;
}

export interface Grant {
	id: string;
	kind: GrantKind;
	label: string;
}

export interface Sharing {
	link: string;
	grants: Grant[];
}

export const accessOptions = ["restricted", "authenticated", "public"] as const;
export const grantKinds = ["email", "google", "github"] as const;
export const algorithms = ["SHA1", "SHA256", "SHA512"] as const;
