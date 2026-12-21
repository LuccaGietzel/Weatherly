import { type NextRequest, NextResponse } from "next/server";

export interface HourlyForecastSlot {
  time: string;
  dt: number;
  temp: number;
  conditionId: number;
  icon: string;
  description: string;
  isDay: boolean;
}

export interface WeeklyForecastDay {
  date: string; // e.g. "2026-12-20"
  dt: number; // Unix timestamp in seconds (UTC noon for clean day formatting)
  highTemp: number;
  lowTemp: number;
  conditionId: number;
  icon: string;
  description: string;
}

export interface WeatherSummary {
  conditionId: number;
  timezone?: number;
  hourlyOffsetSeconds?: number;
  temp: number;
  feelsLike: number;
  humidity: number;
  pressure: number;
  visibility?: number; // in meters
  windSpeed: number;
  windDeg?: number;
  sunrise?: number;
  sunset?: number;
  description: string;
  icon: string;
  hourly: HourlyForecastSlot[];
  weekly: WeeklyForecastDay[];
}

function mapWmoCode(
  code: number,
  isDay = true,
): {
  conditionId: number;
  icon: string;
  description: string;
} {
  const suffix = isDay ? "d" : "n";

  if (code === 0) return { conditionId: 800, icon: `01${suffix}`, description: "Clear sky" };
  if (code === 1) return { conditionId: 801, icon: `02${suffix}`, description: "Mainly clear" };
  if (code === 2) return { conditionId: 802, icon: `03${suffix}`, description: "Partly cloudy" };
  if (code === 3) return { conditionId: 804, icon: `04${suffix}`, description: "Overcast" };
  if (code === 45 || code === 48) {
    return { conditionId: 741, icon: `50${suffix}`, description: "Fog" };
  }
  if (code >= 51 && code <= 57) {
    return { conditionId: 300, icon: `09${suffix}`, description: "Drizzle" };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { conditionId: 500, icon: `10${suffix}`, description: "Rain" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { conditionId: 600, icon: `13${suffix}`, description: "Snow" };
  }
  if (code >= 95) {
    return { conditionId: 200, icon: `11${suffix}`, description: "Thunderstorm" };
  }
  return { conditionId: 800, icon: `01${suffix}`, description: "Clear sky" };
}

async function fetchOpenMeteoForecast(
  lat: number,
  lon: number,
  units: string,
): Promise<{
  hourly: HourlyForecastSlot[];
  weekly: WeeklyForecastDay[];
  utcOffsetSeconds: number;
  currentVisibilityMeters?: number;
}> {
  const tempUnit = units === "imperial" ? "fahrenheit" : "celsius";
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("hourly", "temperature_2m,weather_code,is_day,visibility");
  url.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min");
  url.searchParams.set("temperature_unit", tempUnit);
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "7");

  const res = await fetch(url.toString(), { next: { revalidate: 900 } });
  if (!res.ok) {
    return { hourly: [], weekly: [], utcOffsetSeconds: 0 };
  }

  const data: {
    utc_offset_seconds?: number;
    hourly?: {
      time?: string[];
      temperature_2m?: number[];
      weather_code?: number[];
      is_day?: number[];
      visibility?: number[];
    };
    daily?: {
      time?: string[];
      weather_code?: number[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
    };
  } = await res.json();

  const offset = data.utc_offset_seconds ?? 0;
  const nowShiftedSeconds = Math.floor(Date.now() / 1000) + offset;

  const hourlyTimes = data.hourly?.time ?? [];
  const hourlyTemps = data.hourly?.temperature_2m ?? [];
  const hourlyCodes = data.hourly?.weather_code ?? [];
  const hourlyDays = data.hourly?.is_day ?? [];
  const hourlyVisibilities = data.hourly?.visibility ?? [];

  const hourly: HourlyForecastSlot[] = [];
  let matchedVisibility: number | undefined;

  for (let i = 0; i < hourlyTimes.length; i++) {
    const iso = hourlyTimes[i];
    const parsedUtcSeconds = Math.floor(new Date(`${iso}:00Z`).getTime() / 1000);
    if (Number.isNaN(parsedUtcSeconds)) continue;
    if (parsedUtcSeconds < nowShiftedSeconds - 3600) continue;

    if (matchedVisibility === undefined && typeof hourlyVisibilities[i] === "number") {
      matchedVisibility = hourlyVisibilities[i];
    }

    const isDay = (hourlyDays[i] ?? 1) === 1;
    const mapped = mapWmoCode(hourlyCodes[i] ?? 0, isDay);

    hourly.push({
      time: iso,
      dt: parsedUtcSeconds,
      temp: Math.round(hourlyTemps[i] ?? 0),
      conditionId: mapped.conditionId,
      icon: mapped.icon,
      description: mapped.description,
      isDay,
    });
  }

  const dailyTimes = data.daily?.time ?? [];
  const dailyCodes = data.daily?.weather_code ?? [];
  const dailyHighs = data.daily?.temperature_2m_max ?? [];
  const dailyLows = data.daily?.temperature_2m_min ?? [];

  const weekly: WeeklyForecastDay[] = dailyTimes.map((dateStr, idx) => {
    const mapped = mapWmoCode(dailyCodes[idx] ?? 0, true);
    // Anchor at 12:00 UTC so weekday/month labels never shift due to timezone offsets
    const noonUtcSeconds = Math.floor(new Date(`${dateStr}T12:00:00Z`).getTime() / 1000);

    return {
      date: dateStr,
      dt: noonUtcSeconds,
      highTemp: Math.round(dailyHighs[idx] ?? 0),
      lowTemp: Math.round(dailyLows[idx] ?? 0),
      conditionId: mapped.conditionId,
      icon: mapped.icon,
      description: mapped.description,
    };
  });

  return {
    hourly,
    weekly,
    utcOffsetSeconds: offset,
    currentVisibilityMeters: matchedVisibility,
  };
}

export async function GET(request: NextRequest) {
  const latParam = request.nextUrl.searchParams.get("lat");
  const lonParam = request.nextUrl.searchParams.get("lon");
  const units = request.nextUrl.searchParams.get("units") === "imperial" ? "imperial" : "metric";

  const lat = latParam ? Number(latParam) : NaN;
  const lon = lonParam ? Number(lonParam) : NaN;

  if (Number.isNaN(lat) || Number.isNaN(lon)) {
    return NextResponse.json({ error: "Invalid lat or lon" }, { status: 400 });
  }

  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Missing OPENWEATHER_API_KEY" }, { status: 500 });
  }

  const currentUrl = new URL("https://api.openweathermap.org/data/2.5/weather");
  currentUrl.searchParams.set("lat", String(lat));
  currentUrl.searchParams.set("lon", String(lon));
  currentUrl.searchParams.set("units", units);
  currentUrl.searchParams.set("appid", apiKey);

  const [currentRes, meteoData] = await Promise.all([
    fetch(currentUrl.toString(), { next: { revalidate: 600 } }),
    fetchOpenMeteoForecast(lat, lon, units),
  ]);

  if (!currentRes.ok) {
    return NextResponse.json(
      { error: "Failed to fetch current weather" },
      { status: currentRes.status },
    );
  }

  const currentData: {
    timezone?: number;
    visibility?: number;
    main: {
      temp: number;
      feels_like: number;
      humidity: number;
      pressure: number;
    };
    wind: { speed: number; deg?: number };
    sys?: { sunrise?: number; sunset?: number };
    weather: Array<{ id: number; description: string; icon: string }>;
  } = await currentRes.json();

  const summary: WeatherSummary = {
    conditionId: currentData.weather[0]?.id ?? 800,
    timezone: currentData.timezone,
    hourlyOffsetSeconds: meteoData.utcOffsetSeconds,
    temp: Math.round(currentData.main.temp),
    feelsLike: Math.round(currentData.main.feels_like),
    humidity: currentData.main.humidity,
    pressure: currentData.main.pressure,
    visibility: currentData.visibility ?? meteoData.currentVisibilityMeters,
    windSpeed: currentData.wind.speed,
    windDeg: currentData.wind.deg,
    sunrise: currentData.sys?.sunrise,
    sunset: currentData.sys?.sunset,
    description: currentData.weather[0]?.description ?? "",
    icon: currentData.weather[0]?.icon ?? "01d",
    hourly: meteoData.hourly,
    weekly: meteoData.weekly,
  };

  return NextResponse.json({ weather: summary });
}
