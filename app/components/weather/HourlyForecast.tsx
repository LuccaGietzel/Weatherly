"use client";

import { Clock } from "lucide-react";
import { useState } from "react";
import type { GeoCity } from "@/app/api/cities/route";
import { useCityWeather } from "@/app/hooks/useCityWeather";
import HourlyForecastItem from "./HourlyForecastItem";

interface HourlyForecastProps {
  city?: GeoCity;
}

const DEFAULT_CITY: GeoCity = {
  name: "Winnipeg",
  state: "Manitoba",
  country: "CA",
  lat: 49.8954,
  lon: -97.1385,
};

export default function HourlyForecast({ city = DEFAULT_CITY }: HourlyForecastProps) {
  const { weather, loading } = useCityWeather(city);
  const [show24Hours, setShow24Hours] = useState(false);

  const hourly = weather?.hourly ?? [];
  const count = show24Hours ? 24 : 12;
  const visibleHours = hourly.slice(0, count);

  return (
    <section
      aria-label="Hourly Forecast"
      className="bg-base-200/90 border-base-300/70 flex w-full min-w-0 flex-col gap-4 rounded-2xl border p-4 text-white shadow-sm sm:p-5 lg:px-6 lg:py-5"
    >
      <div className="flex min-h-6 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Clock className="h-4 w-4 shrink-0 text-purple-400 sm:h-5 sm:w-5" />
          <div className="min-w-0">
            <h2 className="text-base leading-tight font-semibold tracking-tight sm:text-lg">
              Hourly Forecast
            </h2>
            <p className="text-[11px] leading-snug text-slate-400 sm:text-xs">
              Upcoming hours; daily highs and lows cover the full day.
            </p>
          </div>
        </div>

        <div className="min-w-24 text-right">
          {hourly.length > 12 && (
            <button
              type="button"
              onClick={() => setShow24Hours((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs leading-snug font-medium text-purple-300 transition-colors hover:text-purple-200 sm:text-sm"
            >
              <span>{show24Hours ? "Next 12 Hours" : "Next 24 Hours"}</span>
              <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
      </div>

      <div className="min-h-28 pb-1">
        {loading && visibleHours.length === 0 ? (
          <div className="flex w-full gap-1 overflow-x-auto lg:justify-between lg:overflow-x-visible">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="skeleton h-24 w-20 shrink-0 rounded-xl lg:w-auto lg:flex-1"
              />
            ))}
          </div>
        ) : (
          <div className="flex w-full gap-1 overflow-x-auto lg:justify-between lg:overflow-x-visible">
            {visibleHours.map((slot) => (
              <HourlyForecastItem key={slot.time} item={slot} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
