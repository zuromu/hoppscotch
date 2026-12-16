import { beforeEach, describe, expect, it, vi } from "vitest"

type FakeSaveContext = {
  originLocation: "user-collection"
  folderPath: string
}

type FakeTab = {
  document: {
    type: "request" | "gql-request"
    saveContext: FakeSaveContext | null
    isDirty: boolean
    request?: { responses: Record<string, unknown> }
    inheritedProperties?: unknown
  }
}

const holder = vi.hoisted(() => ({ tabs: [] as unknown[] }))

// collection.ts reaches the workspace tab service through the DI container.
vi.mock("~/modules/dioc", () => ({
  getService: () => ({
    getTabsRefTo: (pred: (tab: unknown) => boolean) =>
      holder.tabs.filter(pred).map((tab) => ({ value: tab })),
  }),
}))

// Keep the import graph of collection.ts light: the real services pull in the
// whole app (persistence, stores, tab cycles).
vi.mock("~/services/tab/workspace-tabs", () => ({
  WorkspaceTabsService: class {
    static readonly ID = "WORKSPACE_TABS_SERVICE"
  },
}))
vi.mock("~/services/tab/graphql", () => ({
  GQLTabService: class {
    static readonly ID = "GQL_TAB_SERVICE"
  },
}))
vi.mock("~/services/team-collection.service", () => ({
  TeamCollectionsService: class {
    static readonly ID = "TEAM_COLLECTIONS_SERVICE"
  },
}))
vi.mock("~/newstore/collections", () => ({
  cascadeParentCollectionForProperties: vi.fn(),
}))
vi.mock("~/helpers/backend/graphql", () => ({
  GetSingleRequestDocument: {},
}))
vi.mock("~/helpers/backend/GQLClient", () => ({ runGQLQuery: vi.fn() }))
vi.mock("~/helpers/clientLocalVariables", () => ({
  stripClientLocalValuesForWire: (values: unknown) => values,
}))
vi.mock("~/helpers/backend/helpers", () => ({}))
vi.mock("~/helpers/backend/queries/PublishedDocs", () => ({}))

import { resolveSaveContextOnCollectionReorder } from "../collection"

const makeTab = (
  folderPath: string,
  type: FakeTab["document"]["type"] = "request"
): FakeTab => ({
  document: {
    type,
    saveContext: { originLocation: "user-collection", folderPath },
    isDirty: false,
    request: { responses: {} },
    inheritedProperties: {},
  },
})

const tabsService = (tabs: FakeTab[]) => ({
  getTabsRefTo: (pred: (tab: FakeTab) => boolean) =>
    tabs.filter(pred).map((tab) => ({ value: tab })),
})

describe("resolveSaveContextOnCollectionReorder", () => {
  beforeEach(() => {
    holder.tabs = []
  })

  it("shifts a tab inside a folder of a later collection when a collection is removed", () => {
    const tab = makeTab("1/0")
    holder.tabs = [tab]

    resolveSaveContextOnCollectionReorder({
      lastIndex: 0,
      newIndex: -1,
      folderPath: "",
      length: 2,
    })

    expect(tab.document.saveContext?.folderPath).toBe("0/0")
  })

  it("shifts a tab inside a later folder when a folder is removed", () => {
    const tab = makeTab("1/3/0")
    holder.tabs = [tab]

    resolveSaveContextOnCollectionReorder({
      lastIndex: 2,
      newIndex: -1,
      folderPath: "1",
      length: 4,
    })

    expect(tab.document.saveContext?.folderPath).toBe("1/2/0")
  })

  it("shifts nested tabs on a drop reorder too", () => {
    const tab = makeTab("0/1")
    holder.tabs = [tab]

    resolveSaveContextOnCollectionReorder(
      {
        lastIndex: 0,
        newIndex: 2,
        folderPath: "",
        length: 3,
      },
      "drop"
    )

    expect(tab.document.saveContext?.folderPath).toBe("1/1")
  })

  it("resets the save context of a tab in the removed collection", () => {
    const tab = makeTab("0/1")
    holder.tabs = [tab]

    resolveSaveContextOnCollectionReorder({
      lastIndex: 0,
      newIndex: -1,
      folderPath: "",
      length: 2,
    })

    expect(tab.document.saveContext).toBeNull()
    expect(tab.document.isDirty).toBe(true)
  })

  it("shifts GraphQL tabs through the tab service it is given", () => {
    const gqlTab = makeTab("1/0", "gql-request")

    resolveSaveContextOnCollectionReorder(
      {
        lastIndex: 0,
        newIndex: -1,
        folderPath: "",
        length: 2,
      },
      "remove",
      tabsService([gqlTab])
    )

    expect(gqlTab.document.saveContext?.folderPath).toBe("0/0")
  })
})
