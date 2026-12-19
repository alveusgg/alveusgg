import { deserialize, serialize } from "superjson";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { ApiError } from "@/website-api";
import { createNotification } from "@/website-api/notifications";

vi.mock("@/env", () => ({
  env: {
    SITE_URL: "https://website.example",
    SHARED_KEY: "test-shared-key",
  },
}));

const fetchMock = vi.fn<typeof fetch>();

const send = () => createNotification({ tag: "stream" });

function trpcErrorResponse(status: number, code: string) {
  return Response.json(
    {
      error: serialize({
        message: "private server message",
        code: -32001,
        data: { code, httpStatus: status },
      }),
    },
    { status },
  );
}

describe("website API failures", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test("calls the tRPC procedure with the shared key and clears the request timer", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ result: { data: serialize(undefined) } }),
    );

    await expect(send()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();

    const [url, options] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(
      "https://website.example/api/trpc/notifications.createNotification",
    );
    expect(options?.method).toBe("POST");
    expect(deserialize(JSON.parse(String(options?.body)))).toEqual({
      tag: "stream",
    });
    expect(new Headers(options?.headers).get("authorization")).toBe(
      "ApiKey test-shared-key",
    );
  });

  test("reports network failure without retrying and preserves its cause", async () => {
    const cause = new TypeError("connection failed");
    fetchMock.mockRejectedValue(cause);

    await expect(send()).rejects.toMatchObject({
      name: "ApiError",
      kind: "network",
      cause,
      summary: "could not reach website",
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  test("aborts a timed out request and reports a timeout", async () => {
    fetchMock.mockImplementation(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );

    const pending = expect(send()).rejects.toMatchObject({
      kind: "timeout",
      summary: "request timed out",
    });
    await vi.advanceTimersByTimeAsync(10_000);
    await pending;
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  test.each([
    [400, "BAD_REQUEST"],
    [401, "UNAUTHORIZED"],
    [500, "INTERNAL_SERVER_ERROR"],
  ])(
    "reports tRPC error HTTP %i without exposing server text in the chat summary",
    async (status, code) => {
      fetchMock.mockResolvedValue(trpcErrorResponse(status, code));

      await expect(send()).rejects.toMatchObject({
        kind: "http",
        status,
        summary: `website returned HTTP ${status}`,
      });
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );

  test.each([429, 502, 503])(
    "reports non-JSON HTTP %i without exposing server text in the chat summary",
    async (status) => {
      fetchMock.mockResolvedValue(
        new Response("private server response", {
          status,
          statusText: "private status text",
        }),
      );

      await expect(send()).rejects.toMatchObject({
        kind: "http",
        status,
        summary: `website returned HTTP ${status}`,
      });
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );

  test("summaries use fixed descriptions", () => {
    expect(new ApiError("network", "secret").summary).toBe(
      "could not reach website",
    );
    expect(new ApiError("timeout", "secret").summary).toBe("request timed out");
  });
});
