"use client";

import { AlertTriangle, CloudRain, Snowflake, Wind, Zap } from "lucide-react";
import { useMemo } from "react";
import type { GeoCity } from "@/app/api/cities/route";
import type { WeatherSummary } from "@/app/api/weather/route";
import { useCityWeather } from "@/app/hooks/useCityWeather";

export interface WeatherAlertItem {
  id: string;
  severity: "Moderate" | "Severe" | "Advisory";
  title: string;
  timeframe: string;
  kind: "rain" | "snow" | "storm" | "wind" | "cold";
}

interface WeatherAlertsProps {
  city?: GeoCity;
  alerts?: WeatherAlertItem[];
}

const DEFAULT_CITY: GeoCity = {
  name: "Winnipeg",
  state: "Manitoba",
  country: "CA",
  lat: 49.8954,
  lon: -97.1385,
};

function formatHourFromSlot(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString("en-US", {
    timeZone: "UTC",
    hour: "numeric",
  });
}

function deriveAlertsFromWeather(weather: WeatherSummary): WeatherAlertItem[] {
  const generated: WeatherAlertItem[] = [];
  const windKmh = Math.round(weather.windSpeed * 3.6);
  const hourly = weather.hourly ?? [];

  const stormSlot = hourly.find((slot) => slot.conditionId >= 200 && slot.conditionId < 300);
  if (stormSlot || (weather.conditionId >= 200 && weather.conditionId < 300)) {
    const startLabel = stormSlot ? formatHourFromSlot(stormSlot.dt) : "Now";
    generated.push({
      id: "thunderstorm-alert",
      severity: "Severe",
      title: "Thunderstorm activity possible",
      timeframe: `Around ${startLabel}`,
      kind: "storm",
    });
  }

  const snowSlots = hourly.filter(
    (slot) => (slot.conditionId >= 600 && slot.conditionId < 700) || slot.icon.startsWith("13"),
  );
  if (snowSlots.length > 0 || (weather.conditionId < 700 && weather.conditionId >= 600)) {
    const first = snowSlots[0];
    const last = snowSlots[snowSlots.length - 1];
    const timeframe =
      first && last && first.dt !== last.dt
        ? `From ${formatHourFromSlot(first.dt)} – ${formatHourFromSlot(last.dt)}`
        : first
          ? `Around ${formatHourFromSlot(first.dt)}`
          : "Current conditions";

    generated.push({
      id: "snow-alert",
      severity: "Moderate",
      title: "Possible snow tonight",
      timeframe,
      kind: "snow",
    });
  }

  const rainSlots = hourly.filter(
    (slot) =>
      (slot.conditionId >= 300 && slot.conditionId < 600) ||
      slot.icon.startsWith("09") ||
      slot.icon.startsWith("10"),
  );
  if (rainSlots.length > 0) {
    const first = rainSlots[0];
    const last = rainSlots[rainSlots.length - 1];
    const timeframe =
      first && last && first.dt !== last.dt
        ? `From ${formatHourFromSlot(first.dt)} – ${formatHourFromSlot(last.dt)}`
        : `Around ${formatHourFromSlot(first.dt)}`;

    generated.push({
      id: "rain-alert",
      severity: "Moderate",
      title: "Possible rain tonight",
      timeframe,
      kind: "rain",
    });
  }

  if (windKmh >= 45) {
    generated.push({
      id: "wind-alert",
      severity: windKmh >= 65 ? "Severe" : "Advisory",
      title: `Gusty winds up to ${windKmh} km/h`,
      timeframe: "Current conditions",
      kind: "wind",
    });
  }

  if (weather.temp <= -20) {
    generated.push({
      id: "cold-alert",
      severity: "Advisory",
      title: `Extreme cold (${weather.temp}°C)`,
      timeframe: "Current conditions",
      kind: "cold",
    });
  }

  if (generated.length === 0) {
    generated.push({
      id: "no-active-alerts",
      severity: "Advisory",
      title: "No severe weather alerts",
      timeframe: "Conditions look quiet",
      kind: "rain",
    });
  }

  return generated;
}

function AlertKindIcon({ kind }: { kind: WeatherAlertItem["kind"] }) {
  switch (kind) {
    case "storm":
      return <Zap className="h-5 w-5 text-amber-300" />;
    case "snow":
      return <Snowflake className="h-5 w-5 text-sky-300" />;
    case "wind":
      return <Wind className="h-5 w-5 text-teal-300" />;
    case "cold":
      return <Snowflake className="h-5 w-5 text-indigo-300" />;
    default:
      return <CloudRain className="h-5 w-5 text-sky-400" />;
  }
}

const BADGE_STYLES: Record<WeatherAlertItem["severity"], string> = {
  Moderate: "bg-amber-500/20 text-amber-300 border-amber-400/30",
  Severe: "bg-rose-500/20 text-rose-300 border-rose-400/30",
  Advisory: "bg-sky-500/20 text-sky-300 border-sky-400/30",
};

export default function WeatherAlerts({ city = DEFAULT_CITY, alerts }: WeatherAlertsProps) {
  const { weather, loading } = useCityWeather(city);

  const alertList = useMemo(() => {
    if (alerts) return alerts;
    return weather ? deriveAlertsFromWeather(weather) : [];
  }, [alerts, weather]);

  return (
    <section
      aria-label="Weather Alerts"
      className="bg-base-200/90 border-base-300/70 flex w-full min-w-0 flex-col justify-between gap-3 rounded-2xl border p-4 text-white shadow-sm sm:p-5"
    >
      <div className="flex min-h-6 items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 sm:h-5 sm:w-5" />
        <h2 className="text-base leading-tight font-semibold tracking-tight sm:text-lg">Alerts</h2>
      </div>

      <div className="min-h-20">
        {loading && alertList.length === 0 ? (
          <div className="skeleton h-18 w-full rounded-xl" />
        ) : (
          <div className="flex flex-col gap-2.5">
            {alertList.map((alert) => (
              <div
                key={alert.id}
                className="flex min-h-18 items-center gap-3 rounded-xl bg-slate-900/40 px-3 py-2.5"
              >
                <div className="bg-base-300/60 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                  <AlertKindIcon kind={alert.kind} />
                </div>

                <div className="min-w-0 flex-1">
                  <span
                    className={`inline-block rounded-md border px-2 py-0.5 text-[11px] leading-tight font-semibold ${BADGE_STYLES[alert.severity]}`}
                  >
                    {alert.severity}
                  </span>
                  <p className="mt-1 truncate text-xs leading-snug font-semibold text-white sm:text-sm">
                    {alert.title}
                  </p>
                  <p className="truncate text-[11px] leading-snug text-slate-400 sm:text-xs">
                    {alert.timeframe}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
