import { keepPreviousData } from "@tanstack/react-query";
import { useEffect } from "react";

import { trpc } from "@/utils/trpc";

const Weather = () => {
  // Get the current weather every 60s, without any automatic retries
  // Consider the data stale after 10 minutes
  const { data: weather, isStale } = trpc.stream.getWeather.useQuery(
    undefined,
    {
      placeholderData: keepPreviousData,
      refetchInterval: 60 * 1000,
      refetchIntervalInBackground: true,
      retry: false,
      staleTime: 10 * 60 * 1000,
    },
  );

  useEffect(() => {
    // Log the timestamp of the last weather observation
    if (weather?.time.utc) {
      const observedAt = new Date(weather.time.utc);
      console.log(
        `Weather observation received at ${observedAt.toLocaleString()}${isStale ? " (stale)" : ""}`,
      );
    }
  }, [weather, isStale]);

  return (
    weather &&
    !isStale && (
      <p className="text-3xl">
        {weather.temperature.fahrenheit}°F{" "}
        <span className="text-xl">({weather.temperature.celsius}°C)</span>
      </p>
    )
  );
};

export default Weather;
