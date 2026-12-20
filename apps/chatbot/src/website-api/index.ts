import type { AppRouter } from "@alveusgg/alveusgg-website";
import { createTRPCProxyClient, httpLink, TRPCClientError } from "@trpc/client";
import superjson from "superjson";

import { env } from "@/env";

const timeout = 10_000;

export type ApiErrorKind = "timeout" | "network" | "http";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;

  constructor(
    kind: ApiErrorKind,
    message: string,
    options?: { status?: number; cause?: unknown },
  ) {
    super(message, { cause: options?.cause });
    this.name = "ApiError";
    this.kind = kind;
    this.status = options?.status;
  }

  /** Short description that is safe to show in chat. */
  get summary() {
    switch (this.kind) {
      case "timeout":
        return "request timed out";
      case "network":
        return "could not reach website";
      case "http":
        return `website returned HTTP ${this.status}`;
    }
  }
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  let response: Response;
  try {
    response = await fetch(input, {
      ...init,
      signal: init?.signal
        ? AbortSignal.any([init.signal, controller.signal])
        : controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiError("timeout", `Request timed out after ${timeout}ms`, {
        cause: error,
      });
    }
    throw new ApiError("network", "Network error while fetching", {
      cause: error,
    });
  } finally {
    clearTimeout(timeoutId);
  }

  // tRPC can only extract the status from JSON error responses
  if (
    !response.ok &&
    !response.headers.get("content-type")?.includes("application/json")
  ) {
    throw new ApiError(
      "http",
      `HTTP error! status: ${response.status} ${response.statusText}`,
      { status: response.status },
    );
  }

  return response;
}

export const api = createTRPCProxyClient<AppRouter>({
  links: [
    httpLink({
      url: new URL("/api/trpc", env.SITE_URL).toString(),
      transformer: superjson,
      headers: {
        Authorization: `ApiKey ${env.SHARED_KEY}`,
      },
      fetch: fetchWithTimeout,
    }),
  ],
});

/** Wraps a website API call so failures are reported as an {@link ApiError}. */
export async function callApi<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof TRPCClientError) {
      if (error.cause instanceof ApiError) throw error.cause;

      const response = error.meta?.response;
      const status: unknown =
        error.data?.httpStatus ??
        (response instanceof Response ? response.status : undefined);
      if (typeof status === "number") {
        throw new ApiError("http", error.message, { status, cause: error });
      }
    }
    throw error;
  }
}
