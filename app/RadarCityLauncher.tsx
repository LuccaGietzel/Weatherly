"use client";

import { useRouter } from "next/navigation";
import type { GeoCity } from "./api/cities/route";
import WeatherRadar from "./components/weather/WeatherRadar";

export default function RadarCityLauncher({ city }: { city: GeoCity }) {
  const router = useRouter();

  function handleSelectCity(nextCity: GeoCity) {
    const query = new URLSearchParams({
      city: nextCity.name,
      lat: String(nextCity.lat),
      lon: String(nextCity.lon),
    });
    if (nextCity.state) query.set("state", nextCity.state);
    if (nextCity.country) query.set("country", nextCity.country);
    router.push(`/?${query.toString()}`);
  }

  return <WeatherRadar city={city} onSelectCity={handleSelectCity} />;
}
