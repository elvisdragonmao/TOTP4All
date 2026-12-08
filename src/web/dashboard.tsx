import { ArrowClockwiseIcon } from "@phosphor-icons/react/ArrowClockwise";
import { KeyholeIcon } from "@phosphor-icons/react/Keyhole";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/MagnifyingGlass";
import { PlusIcon } from "@phosphor-icons/react/Plus";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Item, Viewer } from "../shared/types.ts";
import { AddItem } from "./add-item.tsx";
import { api, useItems } from "./api.ts";
import { Notice, Status } from "./common.tsx";
import { localizedError, useI18n } from "./i18n.ts";
import { ItemCard } from "./item-card.tsx";
import { ManageItem } from "./manage-item.tsx";

const filters = ["all", "owned", "sharedWithYou"] as const;

export default function Dashboard({ user }: { user: Viewer }) {
	const { t } = useI18n();
	const client = useQueryClient();
	const items = useItems(user.id);
	const [filter, setFilter] = useState<(typeof filters)[number]>("all");
	const [search, setSearch] = useState("");
	const [showAdd, setShowAdd] = useState(false);
	const [manage, setManage] = useState<string>();
	const [notice, setNotice] = useState("");
	const [error, setError] = useState<unknown>();
	const [forgetting, setForgetting] = useState(false);
	const searchValue = search.trim().toLocaleLowerCase();
	const managed = items.data?.items.find(item => item.id === manage);
	const visible =
		items.data?.items.filter(
			item => (filter === "all" || (filter === "owned" ? item.relation === "owner" : item.relation !== "owner")) && (item.name + " " + item.account).toLocaleLowerCase().includes(searchValue)
		) ?? [];

	async function updated(message: string) {
		setNotice(message);
		await client.invalidateQueries({ queryKey: ["items", user.id] });
	}

	async function forget(item: Item) {
		setForgetting(true);
		setError(undefined);
		try {
			await api("/items/" + item.id + "/saved", "DELETE");
			await updated(t.removedFromDashboard);
		} catch (cause) {
			setError(cause);
		} finally {
			setForgetting(false);
		}
	}

	return (
		<main id="content" className="shell app-main">
			<div className="dashboard-heading">
				<h1>{t.yourCodes}</h1>
				<button
					className="btn btn-primary"
					onClick={() => {
						setNotice("");
						setShowAdd(true);
					}}
				>
					<PlusIcon size={21} weight="bold" />
					{t.addCode}
				</button>
			</div>
			<div className="dashboard-tools">
				<div className="view-tabs" aria-label={t.yourCodes}>
					{filters.map(value => (
						<button key={value} className="btn btn-ghost" aria-pressed={filter === value} onClick={() => setFilter(value)}>
							{t[value]}
						</button>
					))}
				</div>
				<div className="flex min-w-0 items-center gap-2">
					<label className="input search-field">
						<MagnifyingGlassIcon size={18} className="muted shrink-0" />
						<input type="search" placeholder={t.search} aria-label={t.search} value={search} onChange={event => setSearch(event.target.value)} />
					</label>
					<button
						className="btn btn-ghost btn-square icon-button"
						aria-label={t.refreshCodes}
						title={t.refreshCodes}
						onClick={() => {
							void items.refetch();
						}}
						disabled={items.isFetching}
					>
						<ArrowClockwiseIcon size={20} />
					</button>
				</div>
			</div>
			{Boolean(error) && (
				<p className="error-message" role="alert">
					{localizedError(t, error)}
				</p>
			)}
			{items.isPending || items.isError ? (
				<Status
					error={items.error}
					retry={() => {
						void items.refetch();
					}}
				/>
			) : visible.length > 0 ? (
				<div className="item-grid">
					{visible.map(item => (
						<ItemCard
							key={item.id}
							item={item}
							clock={items.data}
							onManage={
								item.relation === "owner"
									? () => {
											setNotice("");
											setManage(item.id);
										}
									: undefined
							}
							onForget={
								!forgetting && item.saved
									? () => {
											void forget(item);
										}
									: undefined
							}
						/>
					))}
				</div>
			) : (
				<section className="empty-panel">
					<span className="panel-icon">
						<KeyholeIcon size={30} weight="duotone" />
					</span>
					<h2>{searchValue ? t.noResults : filter === "sharedWithYou" ? t.noShared : t.noCodes}</h2>
					{!searchValue &&
						(filter === "sharedWithYou" ? (
							<p className="muted">{t.sharedEmpty}</p>
						) : (
							<>
								<p className="muted">{t.firstCode}</p>
								<button className="btn" onClick={() => setShowAdd(true)}>
									<PlusIcon size={20} />
									{t.addCode}
								</button>
							</>
						))}
				</section>
			)}
			{showAdd && (
				<AddItem
					onClose={() => setShowAdd(false)}
					onAdded={async () => {
						setShowAdd(false);
						setFilter("all");
						setSearch("");
						await updated(t.codeAdded);
					}}
				/>
			)}
			{managed && <ManageItem key={managed.id} item={managed} onClose={() => setManage(undefined)} onUpdate={updated} />}
			<Notice message={notice} />
		</main>
	);
}
