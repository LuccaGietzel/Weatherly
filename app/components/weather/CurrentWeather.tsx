"use client";

import { faDroplet, faLocationDot, faWind } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Icon } from "@iconify/react";
import { motion } from "framer-motion";
import { Sunrise, Sunset } from "lucide-react";
import { useEffect, useState } from "react";
import type { GeoCity } from "@/app/api/cities/route";
import type { CityPhoto } from "@/app/api/city-photo/route";
import { useCityWeather } from "@/app/hooks/useCityWeather";
import { getMeteoconsIcon } from "@/app/lib/meteocons";

interface CurrentWeatherProps {
  city: GeoCity;
  temperatureText?: string;
}

const photoCache = new Map<string, CityPhoto | null>();

function formatCityTime(timezoneOffsetSeconds?: number, baseDate = new Date()): string {
  const shiftedMs =
    timezoneOffsetSeconds !== undefined
      ? baseDate.getTime() + timezoneOffsetSeconds * 1000
      : baseDate.getTime();
  const cityDate = new Date(shiftedMs);
  const options: Intl.DateTimeFormatOptions | undefined =
    timezoneOffsetSeconds !== undefined ? { timeZone: "UTC" } : undefined;

  const curDate = cityDate.toLocaleDateString([], {
    ...options,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const curTime = cityDate.toLocaleTimeString([], {
    ...options,
    hour: "2-digit",
    minute: "2-digit",
  });

  return `${curDate} • ${curTime}`;
}

function formatCompassDirection(deg?: number): string {
  if (typeof deg !== "number" || Number.isNaN(deg)) return "";
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const index = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return directions[index];
}

function formatSunTime(unixSeconds?: number, timezoneOffsetSeconds?: number): string {
  if (typeof unixSeconds !== "number") return "--:--";
  const hasOffset =
    typeof timezoneOffsetSeconds === "number" && !Number.isNaN(timezoneOffsetSeconds);
  const ms = hasOffset ? (unixSeconds + timezoneOffsetSeconds) * 1000 : unixSeconds * 1000;

  return new Date(ms).toLocaleTimeString([], {
    ...(hasOffset ? { timeZone: "UTC" } : {}),
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CurrentWeather({ city, temperatureText }: CurrentWeatherProps) {
  const { weather } = useCityWeather(city);
  const photoKey = `${city.name.toLowerCase()}|${(city.state ?? "").toLowerCase()}`;
  const [photo, setPhoto] = useState<CityPhoto | null>(() => photoCache.get(photoKey) ?? null);
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    if (weather) {
      setTime(formatCityTime(weather.timezone));
    }
  }, [weather]);

  useEffect(() => {
    if (photoCache.has(photoKey)) {
      setPhoto(photoCache.get(photoKey) ?? null);
      return;
    }

    const controller = new AbortController();

    async function loadPhoto() {
      try {
        const params = new URLSearchParams({
          city: city.name,
          ...(city.state ? { region: city.state } : {}),
        });

        const res = await fetch(`/api/city-photo?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;

        const data: { photo: CityPhoto | null } = await res.json();
        photoCache.set(photoKey, data.photo);
        setPhoto(data.photo);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setPhoto(null);
        }
      }
    }

    loadPhoto();
    return () => controller.abort();
  }, [photoKey, city.name, city.state]);

  const weatherIcon = getMeteoconsIcon(weather?.conditionId, weather?.icon);
  const windKmh = weather ? Math.round(weather.windSpeed * 3.6) : null;
  const windDir = formatCompassDirection(weather?.windDeg);
  const windDisplay =
    windKmh !== null ? `${windKmh} km/h${windDir ? ` ${windDir}` : ""}` : "-- km/h";
  const humidityDisplay = weather ? `${weather.humidity}% humidity` : "--% humidity";
  const sunriseDisplay = formatSunTime(weather?.sunrise, weather?.timezone);
  const sunsetDisplay = formatSunTime(weather?.sunset, weather?.timezone);

  const title = [city.name, city.state, city.country].filter(Boolean).join(", ");
  const tempDisplay = weather ? `${weather.temp}°C` : (temperatureText ?? "--°C");
  const feelsLikeDisplay = weather ? `${weather.feelsLike}°C` : "--°C";
  const conditionDisplay = weather?.description || "Partly cloudy";

  return (
    <motion.div
      initial={{ opacity: 0.9 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="relative flex min-h-60 w-full flex-col justify-between gap-4 overflow-hidden rounded-xl bg-slate-700 p-4 text-white sm:min-h-68 sm:gap-5 sm:p-6 lg:min-h-76 lg:p-8 2xl:p-10"
      style={{
        backgroundImage: photo?.imageUrl ? `url("${photo.imageUrl}")` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-linear-to-r from-[#4d0a63]/85 via-[#4e0466]/40 to-transparent" />

      {/* Header: Location & City Local Time */}
      <div className="relative z-10 min-w-0">
        <h1 className="mb-1 flex items-center gap-2 text-base leading-tight font-medium sm:text-lg lg:text-2xl 2xl:text-3xl">
          <FontAwesomeIcon icon={faLocationDot} className="shrink-0 text-violet-400" />
          <span className="truncate">{title}</span>
        </h1>
        <p className="min-h-4 text-xs leading-snug text-slate-200/90 sm:min-h-5 sm:text-sm lg:min-h-6 lg:text-base 2xl:text-lg">
          {time ?? "\u00A0"}
        </p>
      </div>

      {/* Main Temperature & Condition */}
      <div className="relative z-10 flex flex-wrap items-center gap-4 sm:gap-8 lg:gap-10">
        <div className="flex flex-col">
          <h2 className="text-4xl leading-none font-semibold tracking-tight sm:text-5xl lg:text-6xl 2xl:text-7xl">
            {tempDisplay}
          </h2>
          <p className="mt-1.5 min-h-4 text-xs leading-snug text-slate-200/90 sm:min-h-5 sm:text-sm lg:text-base 2xl:text-lg">
            Feels like {feelsLikeDisplay}
          </p>
        </div>

        <div className="flex flex-col items-center px-4 sm:px-5">
          <Icon
            icon={weatherIcon}
            className="h-16 w-16 shrink-0 sm:h-20 sm:w-20 lg:h-24 lg:w-24 2xl:h-28 2xl:w-28"
          />
          <p className="-mt-2 line-clamp-1 max-w-36 text-center text-xs leading-snug font-medium text-white capitalize sm:max-w-44 sm:text-sm lg:text-base 2xl:text-lg">
            {conditionDisplay}
          </p>
        </div>
      </div>

      {/* Bottom Metric Pills */}
      <div className="relative z-10 flex flex-wrap gap-2 text-xs text-teal-50 sm:gap-2.5 sm:text-sm lg:text-base">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/60 px-2.5 py-1 text-white shadow-lg backdrop-blur-xs sm:px-3">
          <FontAwesomeIcon icon={faWind} className="shrink-0" />
          <p className="leading-snug">{windDisplay}</p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/60 px-2.5 py-1 text-white shadow-lg backdrop-blur-xs sm:px-3">
          <FontAwesomeIcon icon={faDroplet} className="shrink-0 text-purple-400" />
          <p className="leading-snug">{humidityDisplay}</p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/60 px-2.5 py-1 text-white shadow-lg backdrop-blur-xs sm:px-3">
          <Sunrise className="h-3.5 w-3.5 shrink-0 text-yellow-200 sm:h-4 sm:w-4" />
          <p className="leading-snug">{sunriseDisplay}</p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/60 px-2.5 py-1 text-white shadow-lg backdrop-blur-xs sm:px-3">
          <Sunset className="h-3.5 w-3.5 shrink-0 text-yellow-200 sm:h-4 sm:w-4" />
          <p className="leading-snug">{sunsetDisplay}</p>
        </div>
      </div>
    </motion.div>
  );
}
