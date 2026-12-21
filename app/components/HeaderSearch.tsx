"use client";

import { Icon } from "@iconify/react";
import { motion } from "framer-motion";
import { Loader2, LocateFixed } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { GeoCity } from "@/app/api/cities/route";
import {
  loadLastCity,
  ROME_CITY,
  reverseGeocodeCity,
  saveLastCity,
} from "../CityLocationBootstrap";
import SearchBar from "./layout/SearchBar";

export function HeaderSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [locating, setLocating] = useState(false);

  const handleSelectCity = (city: GeoCity) => {
    saveLastCity(city);

    const params = new URLSearchParams(searchParams.toString());
    params.set("city", city.name);
    if (city.state) params.set("state", city.state);
    else params.delete("state");
    params.set("country", city.country);
    params.set("lat", String(city.lat));
    params.set("lon", String(city.lon));

    router.push(`/?${params.toString()}`, { scroll: false });
  };

  const handleLogoClick = () => {
    const city = loadLastCity() ?? ROME_CITY;
    handleSelectCity(city);
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation || locating) return;

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const resolvedCity = await reverseGeocodeCity(
            position.coords.latitude,
            position.coords.longitude,
          );
          handleSelectCity(resolvedCity);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
      },
      { timeout: 8000 },
    );
  };

  return (
    <motion.header
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="navbar bg-base-200 w-full max-w-full flex-wrap items-center justify-between gap-2 overflow-x-clip px-3 pt-3 pb-2 text-gray-200 sm:flex-nowrap sm:gap-3 sm:px-5 lg:gap-4 lg:px-6 2xl:pt-5"
    >
      <motion.button
        type="button"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        transition={{ duration: 0.14 }}
        onClick={handleLogoClick}
        className="btn btn-ghost min-w-0 shrink-0 gap-0 px-1.5 text-base sm:px-2 sm:text-lg lg:text-2xl 2xl:text-3xl"
      >
        <Icon
          icon="meteocons:partly-cloudy-day-fill"
          className="h-9 w-9 shrink-0 sm:h-11 sm:w-11 lg:h-14 lg:w-14 2xl:h-16 2xl:w-16"
        />
        <span className="text-yellow-50">Weathe</span>
        <span className="text-purple-300">r</span>
        <span className="text-purple-400">l</span>
        <span className="text-purple-500">y</span>
      </motion.button>

      <div className="order-3 flex w-full min-w-0 items-center gap-1.5 sm:order-0 sm:w-auto sm:flex-1 sm:justify-center sm:gap-2">
        <SearchBar onSelectCity={handleSelectCity} />
        <motion.button
          type="button"
          whileHover={{ scale: locating ? 1 : 1.04 }}
          whileTap={{ scale: locating ? 1 : 0.96 }}
          transition={{ duration: 0.14 }}
          onClick={handleUseCurrentLocation}
          disabled={locating}
          title="Use current location"
          aria-label="Use current location"
          className="btn btn-sm sm:btn-md 2xl:btn-lg bg-base-300/70 border-base-300 shrink-0 rounded-2xl border text-slate-200 transition-colors hover:border-purple-400/50 hover:bg-purple-600/20 hover:text-white disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin text-purple-300 sm:h-5 sm:w-5" />
          ) : (
            <LocateFixed className="h-4 w-4 text-purple-300 sm:h-5 sm:w-5" />
          )}
        </motion.button>
      </div>

      <nav aria-label="Primary" className="shrink-0">
        <ul className="menu menu-horizontal shrink-0 gap-0.5 px-0 text-xs sm:gap-1.5 sm:px-1 sm:text-sm md:text-base lg:gap-2 lg:text-lg">
          <li>
            <Link href="/about" className="px-2 sm:px-3">
              About
            </Link>
          </li>
          <li>
            <Link href="/contact" className="px-2 sm:px-3">
              Contact
            </Link>
          </li>
        </ul>
      </nav>
    </motion.header>
  );
}
