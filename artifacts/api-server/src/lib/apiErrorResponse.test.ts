import { describe, expect, it } from "vitest";
import { apiErrorResponse } from "./apiErrorResponse.js";

describe("public API error disclosure boundary", () => {
  it.each([500, 502, 503, 504, 599])("redacts internal messages for HTTP %s", status => {
    const error = Object.assign(new Error("private config /opt/private/file test-credential-value"), {
      status, stack: "private stack trace", config: { key: "test-credential-value" },
    });
    expect(apiErrorResponse(error)).toEqual({
      status, body: { error: "internal_server_error" },
    });
  });

  it.each([400, 401, 403, 404, 413, 429])("preserves client-error HTTP %s", status => {
    expect(apiErrorResponse({ status, message: "request_rejected" })).toEqual({
      status, body: { error: "request_rejected" },
    });
  });

  it("supports statusCode from parser and transport errors", () => {
    expect(apiErrorResponse({ statusCode: 413, message: "request entity too large" }))
      .toEqual({ status: 413, body: { error: "request entity too large" } });
  });

  it.each([undefined, null, "private exception", 42, {}, { status: "500" },
    { status: 200, message: "private" }, { status: 700 }, { status: 500.5 }])(
    "fails closed for unknown or invalid thrown values: %j", error => {
      expect(apiErrorResponse(error)).toEqual({
        status: 500, body: { error: "internal_server_error" },
      });
    },
  );

  it("does not serialize arbitrary client-error message objects", () => {
    expect(apiErrorResponse({ status: 400, message: { private: "not public" } }))
      .toEqual({ status: 400, body: { error: "request_failed" } });
  });
});
