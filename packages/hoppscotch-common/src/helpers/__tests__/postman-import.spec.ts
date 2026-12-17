import * as E from "fp-ts/Either"
import { describe, expect, it } from "vitest"

import { hoppPostmanImporter } from "../import-export/import/postman"

const postmanCollectionWithArrayHeader = JSON.stringify({
  info: {
    name: "Array Header Import",
    schema:
      "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  item: [
    {
      name: "Import Array Header",
      request: {
        method: "GET",
        header: [
          {
            key: "Authorization",
            value: ["Basic xxxxx", "Basic xxxxxxxxxxxx="],
          },
          {
            key: "Content-Type",
            value: "application/x-www-form-urlencoded",
          },
        ],
        url: "https://echo.hoppscotch.io/get",
      },
    },
  ],
})

const postmanCollectionWithDuplicateExampleNames = JSON.stringify({
  info: {
    name: "Examples Demo",
    schema:
      "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  item: [
    {
      name: "Examples request",
      request: { method: "GET", url: "http://127.0.0.1:9099/ex" },
      response: [
        {
          name: "Success",
          originalRequest: {
            method: "GET",
            url: "http://127.0.0.1:9099/ex?page=1",
          },
          status: "OK",
          code: 200,
          header: [],
          body: '{"page":1}',
        },
        {
          name: "Success",
          originalRequest: {
            method: "GET",
            url: "http://127.0.0.1:9099/ex?page=2",
          },
          status: "OK",
          code: 200,
          header: [],
          body: '{"page":2}',
        },
      ],
    },
  ],
})

describe("Postman importer", () => {
  it("keeps every example when several have the same name", async () => {
    const result = await hoppPostmanImporter([
      postmanCollectionWithDuplicateExampleNames,
    ])()

    expect(E.isRight(result)).toBe(true)

    if (E.isLeft(result)) {
      throw new Error("Expected Postman import to succeed")
    }

    const responses = result.right[0].requests[0].responses ?? {}

    expect(Object.keys(responses)).toEqual(["Success", "Success (2)"])
    expect(Object.values(responses).map((response) => response.body)).toEqual([
      '{"page":1}',
      '{"page":2}',
    ])
  })

  it("coerces array header values instead of crashing during import", async () => {
    const result = await hoppPostmanImporter([
      postmanCollectionWithArrayHeader,
    ])()

    expect(E.isRight(result)).toBe(true)

    if (E.isLeft(result)) {
      throw new Error("Expected Postman import to succeed")
    }

    expect(result.right[0].requests[0].headers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: "Authorization",
          value: "Basic xxxxx,Basic xxxxxxxxxxxx=",
          active: true,
        }),
        expect.objectContaining({
          key: "Content-Type",
          value: "application/x-www-form-urlencoded",
          active: true,
        }),
      ])
    )
  })
})
