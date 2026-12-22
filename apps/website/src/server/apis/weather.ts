import { z } from "zod";

import { env } from "@/env";

import {
  RedisValueAlreadyExistsError,
  getRedisOptional,
} from "@/server/utils/redis";

import invariant from "@/utils/invariant";
import { rounded } from "@/utils/math";

// https://ibm.co/v2PWSCC
// https://ibm.co/APICom
const observationSchema = z
  .object({
    country: z.string().nullable(),
    epoch: z.number().nullable(),
    humidity: z.number().nullable(),
    lat: z.number().nullable(),
    lon: z.number().nullable(),
    neighborhood: z.string().nullable(),
    obsTimeLocal: z.string().nullable(),
    obsTimeUtc: z.iso.datetime().nullable(),
    qcStatus: z.number().min(-1).max(1).int(),
    realtimeFrequency: z.number().nullable(),
    softwareType: z.string().nullable(),
    solarRadiation: z.number().nullable(),
    stationID: z.string(),
    uv: z.number().nullable(),
    winddir: z.number().nullable(),
  })
  .strict();

const unitsSchema = z
  .object({
    dewpt: z.number().nullable(),
    elev: z.number().nullable(),
    heatIndex: z.number().nullable(),
    precipRate: z.number().nullable(),
    precipTotal: z.number().nullable(),
    pressure: z.number().nullable(),
    temp: z
      .number()
      .refine(
        // something between the weather station and the service is sometimes reporting -40, consider temps -40 and below to be invalid
        (t) => t > -39.99,
        { error: "temperature value not sane" },
      )
      .nullable(),
    windChill: z.number().nullable(),
    windGust: z.number().nullable(),
    windSpeed: z.number().nullable(),
  })
  .strict();

const metricSchema = observationSchema
  .extend({
    metric: unitsSchema,
  })
  .strict();

const imperialSchema = observationSchema
  .extend({
    imperial: unitsSchema,
  })
  .strict();

type CurrentObservation<T extends boolean> = z.infer<
  T extends true ? typeof imperialSchema : typeof metricSchema
>;

const currentObservationsSchema = (imperial: boolean) =>
  z
    .object({
      observations: z
        .array(imperial ? imperialSchema : metricSchema)
        .nonempty()
        .length(1),
    })
    .strict();

export async function getCurrentObservation<T extends boolean>(
  stationId: string,
  imperial: T,
): Promise<CurrentObservation<T>> {
  invariant(env.WEATHER_API_KEY, "WEATHER_API_KEY is required");

  // If we have Redis available, try to cache weather data for 1 minute to reduce API calls
  const redis = getRedisOptional();
  const timeout = 5;
  const expiry = 60;
  const cache = `weather:${stationId}:${imperial ? "imperial" : "metric"}`;
  let lock: { token: string; expiresAt: number } | undefined;

  const cached = async () => {
    if (redis) {
      const raw = await redis.get(cache);
      if (raw) {
        if (z.object({ failed: z.literal(true) }).safeParse(raw).success) {
          throw new Error("Weather data unavailable after an upstream failure");
        }

        try {
          const data =
            await currentObservationsSchema(imperial).parseAsync(raw);
          return data.observations[0] as CurrentObservation<T>;
        } catch (err) {
          console.error("Error parsing cached weather data", err);
          try {
            await redis.del(cache);
          } catch (delErr) {
            console.error("Error deleting cached weather data", delErr);
          }
        }
      }
    }
  };

  if (redis) {
    // Try to get cached weather data from Redis
    const data = await cached();
    if (data) return data;

    // Attempt to acquire a lock from Redis if there isn't already a lock
    try {
      const token = crypto.randomUUID();
      const expiresAt = Date.now() + expiry * 1000;
      await redis.set(`${cache}:lock`, token, { overwrite: false, expiry });
      lock = { token, expiresAt };
    } catch (err) {
      if (!(err instanceof RedisValueAlreadyExistsError)) {
        throw err;
      }

      // If there is already lock in Redis, wait up to the timeout for cached data
      for (let attempt = 0; attempt < timeout * 10; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000 / 10));
        const data = await cached();
        if (data) return data;
      }
      throw new Error(
        "Failed to get weather data from cache after waiting for lock",
        { cause: err },
      );
    }
  }

  // If we didn't get valid cached data, fetch from the API
  let json: unknown;
  let data: z.infer<ReturnType<typeof currentObservationsSchema>>;
  try {
    const response = await fetch(
      `https://api.weather.com/v2/pws/observations/current?stationId=${encodeURIComponent(stationId)}&format=json&units=${imperial ? "e" : "m"}&numericPrecision=decimal&apiKey=${encodeURIComponent(env.WEATHER_API_KEY)}`,
      {
        headers: {
          "User-Agent": "alveus.gg",
        },
        signal: AbortSignal.timeout(timeout * 1000),
      },
    );

    if (response.status !== 200) {
      throw new Error(
        `Error fetching weather data: ${response.status} ${response.statusText}`,
        { cause: await response.text() },
      );
    }

    json = await response.json();
    data = await currentObservationsSchema(imperial).parseAsync(json);
  } catch (err) {
    // If we hold the lock, cache the failure until the lock expires so others fail fast
    // Don't overwrite data from a later lock holder if this write is delayed
    if (redis && lock) {
      const remaining = Math.ceil((lock.expiresAt - Date.now()) / 1000);
      if (remaining > 0) {
        try {
          await redis.set(
            cache,
            { failed: true },
            { overwrite: false, expiry: remaining },
          );
        } catch (cacheErr) {
          if (!(cacheErr instanceof RedisValueAlreadyExistsError)) {
            console.error("Error caching weather failure", cacheErr);
          }
        }
      }
    }
    throw err;
  }

  // If we get valid data from the API, and have Redis available, cache it
  if (redis) {
    try {
      await redis.set(cache, json, { expiry });
    } catch (err) {
      console.error("Error caching weather data", err);
    }

    // Also, if we acquired the current lock, release it
    // Don't release on error, as to avoid thundering herd issues
    if (lock) {
      try {
        const owner = await redis.get(`${cache}:lock`);
        if (owner === lock.token) {
          await redis.del(`${cache}:lock`);
        }
      } catch (err) {
        console.error("Error releasing weather cache lock", err);
      }
    }
  }

  return data.observations[0] as CurrentObservation<T>;
}

const getFeelsLike = (
  temperature: number | null,
  heatIndex: number | null,
  windChill: number | null,
) => {
  if (temperature !== null) {
    if (temperature >= 70 && heatIndex !== null) return heatIndex;
    if (temperature <= 61 && windChill !== null) return windChill;
  }
  return temperature;
};

export async function getWeather() {
  invariant(env.WEATHER_STATION_ID, "WEATHER_STATION_ID is required");

  const weather = await getCurrentObservation(env.WEATHER_STATION_ID, true);
  const feelsLike = getFeelsLike(
    weather.imperial.temp,
    weather.imperial.heatIndex,
    weather.imperial.windChill,
  );

  return {
    time: {
      local: weather.obsTimeLocal,
      utc: weather.obsTimeUtc,
    },
    uvIndex: weather.uv,
    humidity: weather.humidity,
    temperature: {
      fahrenheit: weather.imperial.temp,
      celsius:
        weather.imperial.temp !== null
          ? rounded(((weather.imperial.temp - 32) * 5) / 9, 2)
          : null,
      heatIndex: {
        fahrenheit: weather.imperial.heatIndex,
        celsius:
          weather.imperial.heatIndex !== null
            ? rounded(((weather.imperial.heatIndex - 32) * 5) / 9, 2)
            : null,
      },
      windChill: {
        fahrenheit: weather.imperial.windChill,
        celsius:
          weather.imperial.windChill !== null
            ? rounded(((weather.imperial.windChill - 32) * 5) / 9, 2)
            : null,
      },
      feelsLike: {
        fahrenheit: feelsLike,
        celsius: feelsLike ? rounded(((feelsLike - 32) * 5) / 9, 2) : null,
      },
    },
    pressure: {
      inches: weather.imperial.pressure,
      millibars:
        weather.imperial.pressure !== null
          ? rounded(weather.imperial.pressure * 33.86375, 2)
          : null,
    },
    wind: {
      speed: {
        miles: weather.imperial.windSpeed,
        kilometers:
          weather.imperial.windSpeed !== null
            ? rounded(weather.imperial.windSpeed * 1.60934, 2)
            : null,
      },
      gusts: {
        miles: weather.imperial.windGust,
        kilometers:
          weather.imperial.windGust !== null
            ? rounded(weather.imperial.windGust * 1.60934, 2)
            : null,
      },
      direction: weather.winddir,
    },
    precipitation: {
      rate: {
        inches: weather.imperial.precipRate,
        millimeters:
          weather.imperial.precipRate !== null
            ? rounded(weather.imperial.precipRate * 25.4, 2)
            : null,
      },
      total: {
        inches: weather.imperial.precipTotal,
        millimeters:
          weather.imperial.precipTotal !== null
            ? rounded(weather.imperial.precipTotal * 25.4, 2)
            : null,
      },
    },
  };
}
