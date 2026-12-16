import { beforeEach, describe, expect, test, vi } from "vitest"

// history.ts subscribes to completed requests at import time; the store under
// test does not need the runner, so keep its module graph out of the test.
vi.mock("~/helpers/RequestRunner", () => ({
  executedResponses$: { subscribe: () => ({ unsubscribe: () => {} }) },
}))

import {
  GQLHistoryEntry,
  HISTORY_LIMIT,
  RESTHistoryEntry,
  addGraphqlHistoryEntry,
  addRESTHistoryEntry,
  graphqlHistoryStore,
  makeGQLHistoryEntry,
  makeRESTHistoryEntry,
  restHistoryStore,
  setGraphqlHistoryEntries,
  setRESTHistoryEntries,
} from "~/newstore/history"
import { getDefaultGQLRequest } from "~/helpers/graphql/default"
import { getDefaultRESTRequest } from "~/helpers/rest/default"

const restEntry = (id: number, star = false): RESTHistoryEntry =>
  makeRESTHistoryEntry({
    request: {
      ...getDefaultRESTRequest(),
      endpoint: `https://example.com/${id}`,
    },
    responseMeta: { duration: null, statusCode: null },
    star,
  })

const gqlEntry = (id: number, star = false): GQLHistoryEntry =>
  makeGQLHistoryEntry({
    request: {
      ...getDefaultGQLRequest(),
      url: `https://example.com/graphql/${id}`,
    },
    response: "",
    star,
  })

// Newest first, like the store keeps them: the starred entry is the oldest one.
const fullRESTHistory = () => [
  ...Array.from({ length: HISTORY_LIMIT - 1 }, (_, i) => restEntry(i)),
  restEntry(HISTORY_LIMIT - 1, true),
]

const fullGQLHistory = () => [
  ...Array.from({ length: HISTORY_LIMIT - 1 }, (_, i) => gqlEntry(i)),
  gqlEntry(HISTORY_LIMIT - 1, true),
]

const isStarredREST = (e: RESTHistoryEntry) => e.star
const isStarredGQL = (e: GQLHistoryEntry) => e.star

beforeEach(() => {
  setRESTHistoryEntries([])
  setGraphqlHistoryEntries([])
})

describe("REST history limit", () => {
  test("does not drop a starred entry when the limit is reached", () => {
    setRESTHistoryEntries(fullRESTHistory())

    addRESTHistoryEntry(restEntry(1000))

    const state = restHistoryStore.value.state
    expect(state).toHaveLength(HISTORY_LIMIT)
    expect(state.filter(isStarredREST)).toHaveLength(1)
    expect(state[state.length - 1].request.endpoint).toBe(
      "https://example.com/49"
    )
  })

  test("keeps a starred entry after many more requests", () => {
    setRESTHistoryEntries(fullRESTHistory())

    for (let i = 0; i < HISTORY_LIMIT * 2; i++) {
      addRESTHistoryEntry(restEntry(1000 + i))
    }

    const state = restHistoryStore.value.state
    expect(state.filter(isStarredREST)).toHaveLength(1)
    expect(
      state.some((e) => e.request.endpoint === "https://example.com/49")
    ).toBe(true)
    // Only the unstarred entries are capped, so the starred one is kept on top.
    expect(state.length).toBeLessThanOrEqual(HISTORY_LIMIT + 1)
  })

  test("drops the oldest unstarred entry first", () => {
    setRESTHistoryEntries(fullRESTHistory())

    addRESTHistoryEntry(restEntry(1000))

    const endpoints = restHistoryStore.value.state.map(
      (e) => e.request.endpoint
    )
    expect(endpoints).not.toContain("https://example.com/48")
    expect(endpoints).toContain("https://example.com/49")
  })
})

describe("GraphQL history limit", () => {
  test("does not drop a starred entry when the limit is reached", () => {
    setGraphqlHistoryEntries(fullGQLHistory())

    addGraphqlHistoryEntry(gqlEntry(1000))

    const state = graphqlHistoryStore.value.state
    expect(state).toHaveLength(HISTORY_LIMIT)
    expect(state.filter(isStarredGQL)).toHaveLength(1)
  })
})
