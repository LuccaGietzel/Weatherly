"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import type { GeoCity } from "@/app/api/cities/route";

const STORAGE_KEY = "weatherly:last-city";

export const ROME_CITY: GeoCity = {
  name: "Rome",
  state: "Lazio",
  country: "IT",
  lat: 41.9028,
  lon: 12.4964,
};

interface NominatimReverseResponse {
  name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    state?: string;
    region?: string;
    country_code?: string;
  };
}

function buildCityQuery(city: GeoCity): string {
  const params = new URLSearchParams();
  params.set("city", city.name);
  if (city.state) params.set("state", city.state);
  params.set("country", city.country);
  params.set("lat", String(city.lat));
  params.set("lon", String(city.lon));
  return `/?${params.toString()}`;
}

export function saveLastCity(city: GeoCity) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(city));
  } catch {
    // Ignore storage errors (e.g., private browsing quota)
  }
}

export function loadLastCity(): GeoCity | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeoCity>;
    if (
      typeof parsed?.name === "string" &&
      typeof parsed?.lat === "number" &&
      typeof parsed?.lon === "number"
    ) {
      return {
        name: parsed.name,
        state: parsed.state,
        country: parsed.country ?? "",
        lat: parsed.lat,
        lon: parsed.lon,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function reverseGeocodeCity(lat: number, lon: number): Promise<GeoCity> {
  const roundedLat = Number(lat.toFixed(4));
  const roundedLon = Number(lon.toFixed(4));

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat,
    )}&lon=${encodeURIComponent(lon)}&zoom=10&addressdetails=1`;

    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
      },
    });

    if (res.ok) {
      const data: NominatimReverseResponse = await res.json();
      const addr = data.address;
      const cityName =
        addr?.city ||
        addr?.town ||
        addr?.village ||
        addr?.municipality ||
        addr?.county ||
        data.name;

      if (cityName) {
        return {
          name: cityName,
          state: addr?.state || addr?.region,
          country: addr?.country_code ? addr.country_code.toUpperCase() : "",
          lat: roundedLat,
          lon: roundedLon,
        };
      }
    }
  } catch {
    // Fall back to coordinate label if reverse geocoding request fails
  }

  return {
    name: "My Location",
    country: "",
    lat: roundedLat,
    lon: roundedLon,
  };
}

export default function CityLocationBootstrap() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const hasRunRef = useRef(false);

  const cityParam = searchParams.get("city");
  const stateParam = searchParams.get("state") ?? undefined;
  const countryParam = searchParams.get("country") ?? "";
  const latParam = searchParams.get("lat");
  const lonParam = searchParams.get("lon");

  // Save whenever the user is viewing a city in the URL
  useEffect(() => {
    const lat = latParam ? Number(latParam) : NaN;
    const lon = lonParam ? Number(lonParam) : NaN;

    if (cityParam && Number.isFinite(lat) && Number.isFinite(lon)) {
      saveLastCity({
        name: cityParam,
        state: stateParam,
        country: countryParam,
        lat,
        lon,
      });
    }
  }, [cityParam, stateParam, countryParam, latParam, lonParam]);

  // On initial visit without URL params: load saved city, or ask for location -> fallback to Rome
  useEffect(() => {
    if (hasRunRef.current) return;
    if (cityParam && latParam && lonParam) return;
    hasRunRef.current = true;

    let cancelled = false;

    const savedCity = loadLastCity();
    if (savedCity) {
      router.replace(buildCityQuery(savedCity), { scroll: false });
      return;
    }

    if (!navigator.geolocation) {
      router.replace(buildCityQuery(ROME_CITY), { scroll: false });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const resolvedCity = await reverseGeocodeCity(
          position.coords.latitude,
          position.coords.longitude,
        );
        if (cancelled) return;
        router.replace(buildCityQuery(resolvedCity), { scroll: false });
      },
      () => {
        if (cancelled) return;
        router.replace(buildCityQuery(ROME_CITY), { scroll: false });
      },
      { timeout: 8000 },
    );

    return () => {
      cancelled = true;
    };
  }, [cityParam, latParam, lonParam, router]);

  return null;
}
