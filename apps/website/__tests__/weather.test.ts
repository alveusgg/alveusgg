import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { getCurrentObservation } from "@/server/apis/weather";
import {
  type RedisCache,
  RedisValueAlreadyExistsError,
  UpstashRedisCache,
  getRedisOptional,
} from "@/server/utils/redis";

vi.mock("@/env", () => ({
  env: {
    WEATHER_API_KEY: "test-key",
    UPSTASH_REDIS_REST_URL: "https://redis.example.test",
    UPSTASH_REDIS_REST_TOKEN: "test-token",
  },
}));
vi.mock(import("@/server/utils/redis"), async (importOriginal) => ({
  ...(await importOriginal()),
  getRedisOptional: vi.fn(),
}));

function mockRedis(): RedisCache {
  const entries = new Map<string, { value: unknown; expiresAt: number }>();
  const getEntry = (key: string) => {
    const entry = entries.get(key);
    return entry && entry.expiresAt > Date.now() ? entry : undefined;
  };

  return {
    async get<T>(key: string) {
      return (getEntry(key)?.value as T | undefined) ?? null;
    },
    async set(key, value, options) {
      if (options?.overwrite === false && getEntry(key)) {
        throw new RedisValueAlreadyExistsError(key);
      }
      entries.set(key, {
        value,
        expiresAt: options?.expiry
          ? Date.now() + options.expiry * 1000
          : Infinity,
      });
    },
    async del(key) {
      entries.delete(key);
    },
  };
}

const weatherResponse = (stationID: string, units = "imperial", temp = 70) =>
  Response.json({
    observations: [
      {
        country: null,
        epoch: null,
        humidity: null,
        lat: null,
        lon: null,
        neighborhood: null,
        obsTimeLocal: null,
        obsTimeUtc: null,
        qcStatus: 1,
        realtimeFrequency: null,
        softwareType: null,
        solarRadiation: null,
        stationID,
        uv: null,
        winddir: null,
        [units]: {
          dewpt: null,
          elev: null,
          heatIndex: null,
          precipRate: null,
          precipTotal: null,
          pressure: null,
          temp,
          windChill: null,
          windGust: null,
          windSpeed: null,
        },
      },
    ],
  });

const fetchWeather = vi.fn<typeof fetch>();
const cachedFailure = "Weather data unavailable after an upstream failure";
let redis: RedisCache;

beforeEach(() => {
  vi.useFakeTimers();
  fetchWeather.mockReset();
  vi.stubGlobal("fetch", fetchWeather);
  redis = mockRedis();
  vi.mocked(getRedisOptional).mockReturnValue(redis);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("calls upstream once per station and units for concurrent requests", async () => {
  fetchWeather.mockImplementation(async (input) => {
    const params = new URL(String(input)).searchParams;
    return weatherResponse(
      params.get("stationId") ?? "",
      params.get("units") === "e" ? "imperial" : "metric",
    );
  });

  const requests = Promise.all([
    getCurrentObservation("first", true),
    getCurrentObservation("first", true),
    getCurrentObservation("first", false),
    getCurrentObservation("second", true),
  ]);
  await vi.advanceTimersByTimeAsync(100);
  const results = await requests;

  expect(fetchWeather).toHaveBeenCalledTimes(3);
  expect(results).toMatchObject([
    { stationID: "first", imperial: { temp: 70 } },
    { stationID: "first", imperial: { temp: 70 } },
    { stationID: "first", metric: { temp: 70 } },
    { stationID: "second", imperial: { temp: 70 } },
  ]);
});

test("fails Redis waiters early after an upstream failure, then recovers at the original lock expiry", async () => {
  fetchWeather.mockImplementationOnce(async () => {
    await new Promise((resolve) => setTimeout(resolve, 4_000));
    return new Response("upstream details", { status: 503 });
  });
  fetchWeather.mockResolvedValueOnce(weatherResponse("station"));

  const original = expect(
    getCurrentObservation("station", true),
  ).rejects.toThrow("503");
  await vi.advanceTimersByTimeAsync(0);
  const concurrent = vi.fn();
  const waiter = getCurrentObservation("station", true).catch(concurrent);
  await vi.advanceTimersByTimeAsync(4_200);

  await original;
  expect(concurrent).toHaveBeenCalledWith(
    expect.objectContaining({
      message: cachedFailure,
    }),
  );
  await waiter;

  await vi.advanceTimersByTimeAsync(55_799);
  const immediate = vi.fn();
  const blocked = getCurrentObservation("station", true).catch(immediate);
  await vi.advanceTimersByTimeAsync(0);
  expect(immediate).toHaveBeenCalledWith(
    expect.objectContaining({
      message: cachedFailure,
    }),
  );
  await blocked;
  expect(fetchWeather).toHaveBeenCalledTimes(1);

  await vi.advanceTimersByTimeAsync(1);
  await expect(getCurrentObservation("station", true)).resolves.toMatchObject({
    imperial: { temp: 70 },
  });
  expect(fetchWeather).toHaveBeenCalledTimes(2);
});

test("a delayed failure write does not overwrite data from the next lock holder", async () => {
  const set = redis.set;
  redis.set = async (key, value, options) => {
    if (value && typeof value === "object" && "failed" in value) {
      await new Promise((resolve) => setTimeout(resolve, 61_000));
    }
    return set(key, value, options);
  };
  fetchWeather
    .mockRejectedValueOnce(new Error("Network unavailable"))
    .mockResolvedValueOnce(weatherResponse("station"));

  const failure = vi.fn();
  const failing = getCurrentObservation("station", true).catch(failure);

  // The first lock expires before its failure write lands
  await vi.advanceTimersByTimeAsync(60_000);
  expect(failure).not.toHaveBeenCalled();
  const expected = { stationID: "station", imperial: { temp: 70 } };
  await expect(getCurrentObservation("station", true)).resolves.toMatchObject(
    expected,
  );

  await vi.advanceTimersByTimeAsync(1_000);
  await failing;
  expect(failure).toHaveBeenCalledWith(
    expect.objectContaining({ message: "Network unavailable" }),
  );
  await expect(getCurrentObservation("station", true)).resolves.toMatchObject(
    expected,
  );
  expect(fetchWeather).toHaveBeenCalledTimes(2);
});

test("reads a cached failure through Upstash", async () => {
  const entries = new Map<string, string>();
  fetchWeather.mockRejectedValueOnce(new Error("Network unavailable"));
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    if (new URL(input).hostname === "api.weather.com") {
      return fetchWeather(input, init);
    }

    const commands: [string, string, string?][] = JSON.parse(String(init.body));
    return Response.json(
      commands.map(([command, key, value]) => {
        if (command === "get") return { result: entries.get(key) ?? null };
        if (command === "set" && value !== undefined) {
          if (entries.has(key)) return { result: null };
          entries.set(key, value);
          return { result: "OK" };
        }
        throw new Error(`Unexpected Redis command: ${command}`);
      }),
    );
  });
  vi.mocked(getRedisOptional).mockReturnValue(new UpstashRedisCache());

  await expect(getCurrentObservation("station", true)).rejects.toThrow(
    "Network unavailable",
  );
  const failure = vi.fn();
  const blocked = getCurrentObservation("station", true).catch(failure);
  await vi.advanceTimersByTimeAsync(0);
  expect(failure).toHaveBeenCalledWith(
    expect.objectContaining({ message: cachedFailure }),
  );
  await blocked;
  expect(fetchWeather).toHaveBeenCalledTimes(1);
});

test.each([
  {
    name: "fetch rejection",
    fetch: async () => {
      throw new Error("Network unavailable");
    },
    error: "Network unavailable",
  },
  {
    name: "malformed JSON",
    fetch: async () => new Response("{"),
    error: SyntaxError,
  },
  {
    name: "invalid observation",
    fetch: async () => weatherResponse("station", "imperial", -40),
    error: "temperature value not sane",
  },
])("caches $name as an upstream failure", async ({ fetch, error }) => {
  fetchWeather.mockImplementationOnce(fetch);
  await expect(getCurrentObservation("station", true)).rejects.toThrow(error);

  const failure = vi.fn();
  const blocked = getCurrentObservation("station", true).catch(failure);
  await vi.advanceTimersByTimeAsync(0);
  expect(failure).toHaveBeenCalledWith(
    expect.objectContaining({ message: cachedFailure }),
  );
  await blocked;
  expect(fetchWeather).toHaveBeenCalledTimes(1);
});
