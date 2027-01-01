import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { fetchCommitRange } from "../scripts/contributors/collect.mjs";
import { MAX_RETRIES } from "../scripts/contributors/config.mjs";

type Commit = { sha: string; repository: { full_name: string } };
type Page = {
	total_count: number;
	incomplete_results: boolean;
	items: Commit[];
};

const commit = (sha: string, repo = "fastify/fastify"): Commit => ({
	sha,
	repository: { full_name: repo },
});
const commits = (count: number, prefix = "c") =>
	Array.from({ length: count }, (_, i) => commit(`${prefix}${i}`));

/**
 * Serves `/search/commits` out of `state.commits`. `onRequest` runs before each
 * response, so a test can change the result set between two pages.
 */
const searchClient = (
	state: { commits: Commit[] },
	onRequest: (call: number, page: number) => Partial<Page> | undefined = () =>
		undefined,
) => {
	const pages: number[] = [];
	return {
		pages,
		async request(_route: string, params: Record<string, unknown> = {}) {
			const page = Number(params.page);
			const size = Number(params.per_page);
			pages.push(page);
			const override = onRequest(pages.length, page);
			return {
				data: {
					total_count: state.commits.length,
					incomplete_results: false,
					items: state.commits.slice((page - 1) * size, page * size),
					...override,
				},
			};
		},
	};
};

const collect = (client: ReturnType<typeof searchClient>) =>
	fetchCommitRange(client, "fastify", "2026-11-27", "2026-12-27", {
		retryDelayMs: 0,
	});
const shas = (items: Commit[]) => items.map(({ sha }) => sha).sort();

describe("fetchCommitRange", () => {
	test("reads every page", async () => {
		const state = { commits: commits(250) };
		const client = searchClient(state);
		assert.deepEqual(shas(await collect(client)), shas(state.commits));
		assert.deepEqual(client.pages, [1, 2, 3]);
	});

	test("keeps the same commit from two repositories", async () => {
		const state = {
			commits: [commit("same", "fastify/a"), commit("same", "fastify/b")],
		};
		assert.equal((await collect(searchClient(state))).length, 2);
	});

	test("accepts a commit appended while paging", async () => {
		const state = { commits: commits(150) };
		const client = searchClient(state, (call) => {
			if (call === 2) state.commits = [...state.commits, commit("new")];
			return undefined;
		});
		assert.deepEqual(shas(await collect(client)), shas(state.commits));
	});

	test("drops the duplicate when a commit lands on a page already read", async () => {
		const original = commits(150);
		const state = { commits: original };
		const client = searchClient(state, (call) => {
			if (call === 2) state.commits = [commit("new"), ...state.commits];
			return undefined;
		});
		assert.deepEqual(shas(await collect(client)), shas(original));
	});

	test("follows results pushed onto a new last page", async () => {
		const original = commits(200);
		const state = { commits: original };
		const client = searchClient(state, (call) => {
			if (call === 2) state.commits = [commit("new"), ...state.commits];
			return undefined;
		});
		assert.deepEqual(shas(await collect(client)), shas(original));
		assert.deepEqual(client.pages, [1, 2, 3]);
	});

	test("retries incomplete results", async () => {
		const state = { commits: commits(150) };
		const client = searchClient(state, (call) =>
			call === 1 || call === 3
				? { incomplete_results: true, items: [] }
				: undefined,
		);
		assert.deepEqual(shas(await collect(client)), shas(state.commits));
		assert.deepEqual(client.pages, [1, 1, 2, 2]);
	});

	test("gives up when results stay incomplete", async () => {
		const client = searchClient({ commits: commits(1) }, () => ({
			incomplete_results: true,
		}));
		await assert.rejects(collect(client), /incomplete commit results/);
		assert.equal(client.pages.length, MAX_RETRIES + 1);
	});

	test("still fails when commits are missing", async () => {
		const client = searchClient({ commits: commits(150) }, (_call, page) =>
			page === 2 ? { items: [] } : undefined,
		);
		await assert.rejects(collect(client), /returned 100 of 150 results/);
	});
});
