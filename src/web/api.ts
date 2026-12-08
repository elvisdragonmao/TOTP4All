import { useQuery } from "@tanstack/react-query";
import type { ItemCodes, Session, SharedCode } from "../shared/types.ts";

export class ApiError extends Error {
	constructor(
		public status: number,
		code: string
	) {
		super(code);
	}
}

export async function api<T>(path: string, method = "GET", body?: object): Promise<T> {
	const response = await fetch("/api" + path, {
		method,
		credentials: "same-origin",
		cache: "no-store",
		headers: body ? { "Content-Type": "application/json" } : undefined,
		body: body ? JSON.stringify(body) : undefined
	});
	if (!response.ok) {
		const data = await response.json().catch(() => null);
		throw new ApiError(response.status, data?.error ?? "server_error");
	}
	return response.status === 204 ? (undefined as T) : response.json();
}

export function useSession() {
	return useQuery({ queryKey: ["session"], queryFn: () => api<Session>("/session"), staleTime: 60_000 });
}

export interface ServerClock {
	now: number;
	receivedAt: number;
}

export function serverTime(clock: ServerClock) {
	return clock.now + performance.now() - clock.receivedAt;
}

function refreshAt(data: ServerClock, end: number) {
	return Math.max(250, end - serverTime(data) + 80);
}

function shouldRetry(error: unknown) {
	return !(error instanceof ApiError) || error.status >= 500;
}

export function useItems(userId?: string) {
	return useQuery({
		queryKey: ["items", userId],
		enabled: Boolean(userId),
		queryFn: async () => ({ ...(await api<ItemCodes>("/items")), receivedAt: performance.now() }),
		refetchInterval: query => {
			if (query.state.error) return shouldRetry(query.state.error) ? 3000 : false;
			const data = query.state.data;
			if (!data?.items.length) return 30_000;
			return refreshAt(data, Math.min(...data.items.map(item => item.validUntil)));
		}
	});
}

export function useShared(token: string | null, userId: string | undefined, enabled: boolean) {
	return useQuery({
		queryKey: ["shared", token, userId],
		enabled: Boolean(token) && enabled,
		queryFn: async () => ({ ...(await api<SharedCode>("/shared", "POST", { token })), receivedAt: performance.now() }),
		refetchInterval: query => {
			if (query.state.error) return shouldRetry(query.state.error) ? 3000 : false;
			const data = query.state.data;
			return data ? refreshAt(data, data.item.validUntil) : false;
		}
	});
}

export function shareUrl(token: string) {
	return window.location.origin + "/share#" + token;
}

export async function copyText(value: string) {
	try {
		await navigator.clipboard.writeText(value);
	} catch {
		throw new Error("copy_error");
	}
}
