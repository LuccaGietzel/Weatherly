"use client";

import { CalendarDays } from "lucide-react";
import type { GeoCity } from "@/app/api/cities/route";
import { useCityWeather } from "@/app/hooks/useCityWeather";
import WeeklyForecastItem from "./WeeklyForecastItem";

interface WeeklyForecastProps {
  city?: GeoCity;
}

const DEFAULT_CITY: GeoCity = {
  name: "Winnipeg",
  state: "Manitoba",
  country: "CA",
  lat: 49.8954,
  lon: -97.1385,
};

export default function WeeklyForecast({ city = DEFAULT_CITY }: WeeklyForecastProps) {
  const { weather, loading } = useCityWeather(city);
  const weekly = weather?.weekly ?? [];
  const visibleDays = weekly.slice(0, 7);

  return (
    <section
      aria-label="7-Day Forecast"
      className="bg-base-200/90 border-base-300/70 flex w-full min-w-0 flex-col gap-3 rounded-2xl border p-4 text-white shadow-sm sm:p-5 lg:p-6"
    >
      <div className="flex min-h-6 items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="h-4 w-4 shrink-0 text-purple-400 sm:h-5 sm:w-5" />
          <h2 className="text-base leading-tight font-semibold sm:text-lg lg:text-xl">
            7-Day Forecast
          </h2>
        </div>
      </div>

      <div className="min-h-32 pb-1">
        {loading && visibleDays.length === 0 ? (
          <div className="flex w-full gap-1.5 overflow-x-auto lg:justify-between lg:overflow-x-visible">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div
                key={idx}
                className="skeleton h-28 w-24 shrink-0 rounded-xl lg:w-auto lg:flex-1"
              />
            ))}
          </div>
        ) : (
          <div className="flex w-full gap-1.5 overflow-x-auto lg:justify-between lg:overflow-x-visible">
            {visibleDays.map((day) => (
              <WeeklyForecastItem key={day.date} item={day} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
