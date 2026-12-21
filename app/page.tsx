import { MotionConfig } from "framer-motion";
import { Suspense } from "react";
import type { GeoCity } from "./api/cities/route";
import CityLocationBootstrap from "./CityLocationBootstrap";
import CurrentWeather from "./components/weather/CurrentWeather";
import HourlyForecast from "./components/weather/HourlyForecast";
import WeatherAlerts from "./components/weather/WeatherAlerts";
import WeatherDetails from "./components/weather/WeatherDetails";
import WeatherRadar from "./components/weather/WeatherRadar";
import WeeklyForecast from "./components/weather/WeeklyForecast";

export type WeatherSearchParams = Promise<{
  city?: string;
  state?: string;
  country?: string;
  lat?: string;
  lon?: string;
}>;

const DEFAULT_CITY: GeoCity = {
  name: "Rome",
  state: "Lazio",
  country: "IT",
  lat: 41.9028,
  lon: 12.4964,
};

function resolveCity(params: {
  city?: string;
  state?: string;
  country?: string;
  lat?: string;
  lon?: string;
}): GeoCity {
  const parsedLat = params.lat ? Number(params.lat) : NaN;
  const parsedLon = params.lon ? Number(params.lon) : NaN;

  if (params.city && Number.isFinite(parsedLat) && Number.isFinite(parsedLon)) {
    return {
      name: params.city,
      state: params.state,
      country: params.country ?? "",
      lat: parsedLat,
      lon: parsedLon,
    };
  }

  return DEFAULT_CITY;
}

function DashboardSkeleton() {
  return (
    <div className="flex w-full flex-col gap-4 lg:gap-6">
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-6">
        <div className="skeleton h-64 w-full rounded-2xl sm:h-72 lg:h-80" />
        <div className="skeleton h-80 w-full rounded-2xl" />
      </section>

      <section className="grid grid-cols-1">
        <div className="skeleton h-44 w-full rounded-2xl" />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,10fr)_minmax(0,4fr)] lg:gap-6">
        <div className="skeleton h-48 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 lg:grid-rows-[auto_auto] lg:items-start">
          <div className="skeleton h-52 w-full rounded-2xl" />
          <div className="skeleton h-32 w-full rounded-2xl" />
        </div>
      </section>
    </div>
  );
}

async function DashboardContent({ searchParams }: { searchParams: WeatherSearchParams }) {
  const params = await searchParams;
  const selectedCity = resolveCity(params);

  return (
    <>
      {/* Row 1: Current Weather + Radar */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-6">
        <CurrentWeather city={selectedCity} />
        <div className="h-80 w-full">
          <WeatherRadar city={selectedCity} />
        </div>
      </section>

      {/* Row 2: Hourly Forecast */}
      <section className="grid grid-cols-1">
        <HourlyForecast city={selectedCity} />
      </section>

      {/* Row 3: Weekly Forecast + Details & Alerts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,10fr)_minmax(0,4fr)] lg:gap-6">
        <WeeklyForecast city={selectedCity} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 lg:grid-rows-[auto_auto] lg:items-start">
          <WeatherDetails city={selectedCity} />
          <WeatherAlerts city={selectedCity} />
        </div>
      </section>
    </>
  );
}

export default function Home({ searchParams }: { searchParams: WeatherSearchParams }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex w-full flex-1 flex-col gap-4 px-4 pt-2 pb-6 sm:px-6 lg:gap-6 lg:px-8 xl:px-10 2xl:px-12">
        <Suspense fallback={null}>
          <CityLocationBootstrap />
        </Suspense>

        <Suspense fallback={<DashboardSkeleton />}>
          <DashboardContent searchParams={searchParams} />
        </Suspense>
      </div>
    </MotionConfig>
  );
}
