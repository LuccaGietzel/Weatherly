"use client";

import { BarChart3, Compass, Droplets, Eye, Gauge, Wind } from "lucide-react";
import type { GeoCity } from "@/app/api/cities/route";
import { useCityWeather } from "@/app/hooks/useCityWeather";

interface WeatherDetailsProps {
  city?: GeoCity;
}

const DEFAULT_CITY: GeoCity = {
  name: "Winnipeg",
  state: "Manitoba",
  country: "CA",
  lat: 49.8954,
  lon: -97.1385,
};

function formatCompassDirection(deg?: number): string {
  if (typeof deg !== "number" || Number.isNaN(deg)) return "--";
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const index = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return directions[index];
}

function formatVisibility(visibilityMeters?: number): string {
  if (typeof visibilityMeters !== "number" || Number.isNaN(visibilityMeters)) {
    return "16 km";
  }
  const km = Math.round(visibilityMeters / 1000);
  return `${Math.max(km, 1)} km`;
}

export default function WeatherDetails({ city = DEFAULT_CITY }: WeatherDetailsProps) {
  const { weather, loading } = useCityWeather(city);

  const windKmh = weather ? Math.round(weather.windSpeed * 3.6) : null;
  const windDirection = formatCompassDirection(weather?.windDeg);

  const rows = [
    {
      label: "Humidity",
      value: weather ? `${weather.humidity}%` : "--%",
      icon: Droplets,
      iconClass: "text-sky-400",
    },
    {
      label: "Wind Speed",
      value: windKmh !== null ? `${windKmh} km/h` : "-- km/h",
      icon: Wind,
      iconClass: "text-teal-300",
    },
    {
      label: "Wind Direction",
      value: windDirection,
      icon: Compass,
      iconClass: "text-purple-300",
    },
    {
      label: "Pressure",
      value: weather ? `${weather.pressure} hPa` : "-- hPa",
      icon: Gauge,
      iconClass: "text-amber-300",
    },
    {
      label: "Visibility",
      value: formatVisibility(weather?.visibility),
      icon: Eye,
      iconClass: "text-indigo-300",
    },
  ];

  return (
    <section
      aria-label="Weather Details"
      className="bg-base-200/90 border-base-300/70 flex h-fit w-full min-w-0 flex-col justify-between gap-3 rounded-2xl border p-4 text-white shadow-sm sm:p-5"
    >
      <div className="flex min-h-6 items-center gap-2.5">
        <BarChart3 className="h-4 w-4 shrink-0 text-purple-400 sm:h-5 sm:w-5" />
        <h2 className="text-base leading-tight font-semibold tracking-tight sm:text-lg">
          Weather Details
        </h2>
      </div>

      <div className="min-h-40">
        {loading && !weather ? (
          <div className="flex flex-col gap-2.5 sm:gap-3">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="skeleton h-5 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          <dl className="flex flex-col gap-2.5 sm:gap-3">
            {rows.map((row) => {
              const IconComponent = row.icon;

              return (
                <div
                  key={row.label}
                  className="flex min-h-5 items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <dt className="flex min-w-0 items-center gap-2.5 text-slate-300">
                    <IconComponent className={`h-4 w-4 shrink-0 ${row.iconClass}`} />
                    <span className="truncate leading-snug">{row.label}</span>
                  </dt>
                  <dd className="shrink-0 leading-snug font-semibold text-white">{row.value}</dd>
                </div>
              );
            })}
          </dl>
        )}
      </div>
    </section>
  );
}
