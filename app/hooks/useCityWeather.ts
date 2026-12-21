"use client";

import { useEffect, useState } from "react";
import type { GeoCity } from "@/app/api/cities/route";
import type { WeatherSummary } from "@/app/api/weather/route";

export type WeatherData = WeatherSummary & { visibility?: number };

const MAX_CACHE_ENTRIES = 50;
const weatherCache = new Map<string, WeatherData>();
const inflightRequests = new Map<string, Promise<WeatherData | null>>();

function getCacheKey(lat: number, lon: number, units = "metric") {
  return `${lat.toFixed(4)},${lon.toFixed(4)},${units}`;
}

function setCachedWeather(key: string, data: WeatherData) {
  if (weatherCache.has(key)) {
    weatherCache.delete(key);
  } else if (weatherCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = weatherCache.keys().next().value;
    if (oldestKey !== undefined) {
      weatherCache.delete(oldestKey);
    }
  }
  weatherCache.set(key, data);
}

async function fetchWeatherOnce(
  lat: number,
  lon: number,
  units = "metric",
): Promise<WeatherData | null> {
  const key = getCacheKey(lat, lon, units);

  const cached = weatherCache.get(key);
  if (cached) return cached;

  const existing = inflightRequests.get(key);
  if (existing) return existing;

  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    units,
  });

  const promise = fetch(`/api/weather?${params.toString()}`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data: { weather?: WeatherData } = await res.json();
      if (data.weather) {
        setCachedWeather(key, data.weather);
        return data.weather;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, promise);
  return promise;
}

export function useCityWeather(city: GeoCity, units = "metric") {
  const { lat, lon } = city;
  const key = getCacheKey(lat, lon, units);

  const [weather, setWeather] = useState<WeatherData | null>(() => weatherCache.get(key) ?? null);
  const [loading, setLoading] = useState<boolean>(() => !weatherCache.has(key));

  useEffect(() => {
    const cached = weatherCache.get(key);
    if (cached) {
      setWeather(cached);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setWeather(null);
    setLoading(true);

    fetchWeatherOnce(lat, lon, units).then((result) => {
      if (cancelled) return;
      setWeather(result);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [key, lat, lon, units]);

  return { weather, loading };
}
