"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Maximize2, Radio, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { GeoCity } from "@/app/api/cities/route";

const WeatherRadarMap = dynamic(() => import("./WeatherRadarMap"), {
  ssr: false,
  loading: () => <div className="skeleton h-full w-full rounded-none" />,
});

interface WeatherRadarProps {
  city?: GeoCity;
  onSelectCity?: (city: GeoCity) => void;
}

const DEFAULT_CITY: GeoCity = {
  name: "Winnipeg",
  state: "Manitoba",
  country: "CA",
  lat: 49.8954,
  lon: -97.1385,
};

export default function WeatherRadar({ city = DEFAULT_CITY, onSelectCity }: WeatherRadarProps) {
  const [expanded, setExpanded] = useState(false);
  const backdropPointerDownRef = useRef(false);

  useEffect(() => {
    if (!expanded) {
      backdropPointerDownRef.current = false;
      return;
    }

    const scrollY = window.scrollY;
    const isSmallScreen = window.matchMedia("(max-width: 639px)").matches;
    const body = document.body;
    const root = document.documentElement;
    const previousBodyStyles = {
      overflow: body.style.overflow,
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
    };
    const previousRootOverflow = root.style.overflow;

    root.style.overflow = "hidden";
    body.style.overflow = "hidden";
    if (isSmallScreen) {
      body.style.position = "fixed";
      body.style.top = `-${scrollY}px`;
      body.style.width = "100%";
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExpanded(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      root.style.overflow = previousRootOverflow;
      body.style.overflow = previousBodyStyles.overflow;
      body.style.position = previousBodyStyles.position;
      body.style.top = previousBodyStyles.top;
      body.style.width = previousBodyStyles.width;
      if (isSmallScreen) {
        window.scrollTo(0, scrollY);
      }
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [expanded]);

  function handleSelectCity(nextCity: GeoCity) {
    setExpanded(false);
    onSelectCity?.(nextCity);
  }

  return (
    <>
      <section
        aria-label="Weather Radar"
        className="bg-base-200/90 border-base-300/70 flex h-80 w-full min-w-0 flex-col overflow-hidden rounded-2xl border text-white shadow-sm"
      >
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-4 sm:px-5">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 shrink-0 text-purple-400 sm:h-5 sm:w-5" />
            <h2 className="text-base leading-tight font-semibold tracking-tight sm:text-lg">
              Weather Radar
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="Expand Weather Radar"
            className="hover:bg-base-300/60 shrink-0 rounded-lg p-1.5 text-slate-300 transition-transform duration-150 hover:scale-105 hover:text-white active:scale-95"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>

        <div className="relative z-0 h-[calc(20rem-3rem)] w-full overflow-hidden">
          {!expanded ? (
            <div className="h-full w-full">
              <WeatherRadarMap city={city} interactive={false} onExpand={() => setExpanded(true)} />
            </div>
          ) : (
            <div className="bg-base-300/40 flex h-full w-full items-center justify-center text-xs text-slate-400">
              Expanded in modal
            </div>
          )}
        </div>
      </section>

      <AnimatePresence>
        {expanded && (
          <motion.div
            key="radar-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`Weather Radar for ${city.name}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            onPointerDown={(e) => {
              backdropPointerDownRef.current = e.target === e.currentTarget;
            }}
            onClick={(e) => {
              const startedOnBackdrop =
                backdropPointerDownRef.current && e.target === e.currentTarget;
              backdropPointerDownRef.current = false;
              if (startedOnBackdrop) {
                setExpanded(false);
              }
            }}
            className="fixed inset-0 z-9999 flex items-center justify-center overscroll-none bg-black/75 p-0 backdrop-blur-xs lg:p-4"
          >
            <motion.div
              key="radar-modal-card"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              onPointerDown={() => {
                backdropPointerDownRef.current = false;
              }}
              onClick={(e) => e.stopPropagation()}
              className="bg-base-200 border-base-300 flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border-0 text-white shadow-2xl lg:h-[75vh] lg:w-full lg:max-w-4xl lg:rounded-2xl lg:border"
            >
              <div className="border-base-300 flex items-center justify-between border-b px-3.5 py-2 sm:px-5 sm:py-3.5">
                <div className="flex items-center gap-2">
                  <Radio className="h-4 w-4 shrink-0 text-purple-400 sm:h-5 sm:w-5" />
                  <h3 className="text-sm font-semibold sm:text-lg">Weather Radar — {city.name}</h3>
                </div>

                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  aria-label="Close Weather Radar"
                  className="hover:bg-base-300/60 shrink-0 rounded-lg p-1 text-slate-300 transition-transform duration-150 hover:scale-105 hover:text-white active:scale-95 sm:p-1.5"
                >
                  <X className="h-4 w-4 sm:h-5 sm:w-5" />
                </button>
              </div>

              <div className="relative z-0 flex-1 overflow-hidden">
                <WeatherRadarMap
                  city={city}
                  interactive={true}
                  onSelectCity={onSelectCity ? handleSelectCity : undefined}
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
