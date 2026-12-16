import { beforeEach, describe, expect, it, vi } from "vitest"

const holder = vi.hoisted(() => ({
  tabService: null as unknown as {
    getTabsRefTo: (fn: (tab: any) => boolean) => any[]
  },
}))

vi.mock("~/modules/dioc", () => ({
  getService: () => holder.tabService,
}))

vi.mock("~/helpers/backend/graphql", () => ({
  GetSingleRequestDocument: {},
}))

vi.mock("~/helpers/backend/GQLClient", () => ({
  runGQLQuery: vi.fn(),
}))

vi.mock("~/services/tab/workspace-tabs", () => ({
  WorkspaceTabsService: class {},
}))

vi.mock("~/services/tab/graphql", () => ({
  GQLTabService: class {},
}))

vi.mock("~/services/team-collection.service", () => ({
  TeamCollectionsService: class {},
}))

vi.mock("~/newstore/collections", () => ({
  cascadeParentCollectionForProperties: vi.fn(),
}))

vi.mock("~/helpers/backend/helpers", () => ({}))

vi.mock("~/helpers/backend/queries/PublishedDocs", () => ({}))

vi.mock("~/helpers/clientLocalVariables", () => ({
  stripClientLocalValuesForWire: vi.fn(),
}))

import {
  isPathInside,
  resolveSaveContextAfterCollectionDelete,
  resolveSaveContextOnCollectionReorder,
} from "../collection"

type RequestTab = {
  value: {
    id: string
    document: {
      type: "request"
      request: { responses: Record<string, unknown> }
      isDirty: boolean
      inheritedProperties?: unknown
      saveContext:
        | {
            originLocation: "user-collection"
            folderPath: string
            requestIndex?: number
          }
        | null
        | undefined
    }
  }
}

const makeRequestTab = (folderPath: string): RequestTab => ({
  value: {
    id: folderPath,
    document: {
      type: "request",
      request: { responses: {} },
      isDirty: false,
      saveContext: {
        originLocation: "user-collection",
        folderPath,
        requestIndex: 0,
      },
    },
  },
})

const useTabs = (tabs: RequestTab[]) => {
  holder.tabService = {
    getTabsRefTo: (fn) => tabs.filter((tab) => fn(tab.value)),
  }
  return tabs
}

describe("resolveSaveContextOnCollectionReorder", () => {
  beforeEach(() => {
    holder.tabService = null as any
  })

  it("shifts a tab inside a folder when a collection above it is deleted", () => {
    const [tab] = useTabs([makeRequestTab("1/0")])

    resolveSaveContextOnCollectionReorder({
      lastIndex: 0,
      newIndex: -1,
      folderPath: "",
      length: 3,
    })

    expect(tab.value.document.saveContext?.folderPath).toBe("0/0")
  })

  it("shifts a deeply nested tab by the same amount", () => {
    const [tab] = useTabs([makeRequestTab("2/1/0")])

    resolveSaveContextOnCollectionReorder({
      lastIndex: 0,
      newIndex: -1,
      folderPath: "",
      length: 3,
    })

    expect(tab.value.document.saveContext?.folderPath).toBe("1/1/0")
  })

  it("still shifts a tab that sits directly in the collection", () => {
    const [tab] = useTabs([makeRequestTab("1")])

    resolveSaveContextOnCollectionReorder({
      lastIndex: 0,
      newIndex: -1,
      folderPath: "",
      length: 3,
    })

    expect(tab.value.document.saveContext?.folderPath).toBe("0")
  })

  it("does not touch a tab in a collection that did not move", () => {
    const [tab] = useTabs([makeRequestTab("0/1")])

    resolveSaveContextOnCollectionReorder({
      lastIndex: 2,
      newIndex: -1,
      folderPath: "",
      length: 3,
    })

    expect(tab.value.document.saveContext?.folderPath).toBe("0/1")
  })

  it("clears a tab of the deleted collection", () => {
    const [tab] = useTabs([makeRequestTab("0/1")])

    resolveSaveContextOnCollectionReorder({
      lastIndex: 0,
      newIndex: -1,
      folderPath: "",
      length: 3,
    })

    expect(tab.value.document.saveContext).toBeNull()
    expect(tab.value.document.isDirty).toBe(true)
  })
})

type GqlTab = {
  value: {
    document: {
      request: object
      isDirty: boolean
      saveContext?: {
        originLocation: "user-collection"
        folderPath: string
        requestIndex: number
      }
    }
  }
}

const makeGqlTab = (folderPath: string): GqlTab => ({
  value: {
    document: {
      request: {},
      isDirty: false,
      saveContext: {
        originLocation: "user-collection",
        folderPath,
        requestIndex: 0,
      },
    },
  },
})

const useGqlTabs = (tabs: GqlTab[]) => {
  holder.tabService = {
    getTabsRefTo: (fn) => tabs.filter((tab) => fn(tab.value)),
  }
  return tabs
}

describe("resolveSaveContextAfterCollectionDelete", () => {
  beforeEach(() => {
    holder.tabService = null as any
  })

  it("moves a tab inside a later collection up by one", () => {
    const [tab] = useGqlTabs([makeGqlTab("2/0")])

    resolveSaveContextAfterCollectionDelete(0)

    expect(tab.value.document.saveContext?.folderPath).toBe("1/0")
  })

  it("moves a tab that sits directly in a later collection up by one", () => {
    const [tab] = useGqlTabs([makeGqlTab("1")])

    resolveSaveContextAfterCollectionDelete(0)

    expect(tab.value.document.saveContext?.folderPath).toBe("0")
  })

  it("leaves tabs of the deleted collection and of earlier ones alone", () => {
    const [inDeleted, earlier] = useGqlTabs([
      makeGqlTab("0/1"),
      makeGqlTab("0"),
    ])

    resolveSaveContextAfterCollectionDelete(1)

    expect(inDeleted.value.document.saveContext?.folderPath).toBe("0/1")
    expect(earlier.value.document.saveContext?.folderPath).toBe("0")
  })
})

describe("isPathInside", () => {
  it("matches the root itself and paths below it", () => {
    expect(isPathInside("1", "1")).toBe(true)
    expect(isPathInside("1/0", "1")).toBe(true)
  })

  it("does not match a longer index that starts with the same digits", () => {
    expect(isPathInside("10/0", "1")).toBe(false)
  })
})
