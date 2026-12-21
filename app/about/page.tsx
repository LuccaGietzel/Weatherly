"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { CloudSun, Cpu, Layers, MapPin, Radar, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import type { GeoCity } from "@/app/api/cities/route";
import { loadLastCity, ROME_CITY } from "@/app/CityLocationBootstrap";

const STACK_ITEMS = [
  {
    title: "Next.js 16 App Router",
    description: "Server-streamed sections with URL-synced city selection and Suspense boundaries.",
    icon: Layers,
    accent: "text-purple-400",
  },
  {
    title: "OpenWeatherMap + Open-Meteo",
    description:
      "Combines live current conditions and visibility with 1-hour hourly and 7-day forecasts.",
    icon: CloudSun,
    accent: "text-amber-300",
  },
  {
    title: "Interactive Radar & Icons",
    description:
      "Leaflet map with live radar tiles, city pin markers, expand modal, and Meteocons.",
    icon: Radar,
    accent: "text-sky-400",
  },
  {
    title: "Tailwind CSS & Framer Motion",
    description: "Responsive card grids, smooth transitions, and subtle motion cues across views.",
    icon: Cpu,
    accent: "text-teal-300",
  },
];

function buildCityDashboardUrl(city: GeoCity): string {
  const params = new URLSearchParams();
  params.set("city", city.name);
  if (city.state) params.set("state", city.state);
  params.set("country", city.country);
  params.set("lat", String(city.lat));
  params.set("lon", String(city.lon));
  return `/?${params.toString()}`;
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.12,
    },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 18, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring" as const,
      stiffness: 260,
      damping: 24,
    },
  },
};

export default function AboutPage() {
  const router = useRouter();
  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  const orbY = useTransform(scrollYProgress, [0, 1], [0, 60]);
  const orbScale = useTransform(scrollYProgress, [0, 1], [1, 1.15]);

  function handleBackToForecast() {
    const lastCity = loadLastCity() ?? ROME_CITY;
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    router.push(buildCityDashboardUrl(lastCity), { scroll: true });
  }

  return (
    <main className="flex w-full flex-1 flex-col gap-6 px-4 pt-2 pb-10 text-white sm:px-6 lg:gap-8 lg:px-8 xl:px-10 2xl:px-12">
      {/* Animated Hero Banner */}
      <section
        ref={heroRef}
        className="bg-base-200/90 border-base-300/70 relative overflow-hidden rounded-2xl border p-6 shadow-sm sm:p-8 lg:p-10"
      >
        <motion.div
          style={{ y: orbY, scale: orbScale }}
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-64 w-64 rounded-full bg-purple-600/20 blur-3xl"
        />
        <motion.div
          animate={{ y: [0, -8, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          aria-hidden="true"
          className="pointer-events-none absolute right-8 bottom-4 hidden h-20 w-20 items-center justify-center rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xs sm:flex"
        >
          <Sparkles className="h-9 w-9 text-purple-300" aria-hidden="true" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="relative z-10 max-w-2xl space-y-3"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/25 bg-purple-500/15 px-3 py-1 text-xs font-medium text-purple-200">
            <MapPin className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
            <span>Built for clear, fast local forecasts</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
            About Weatherly
          </h1>

          <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
            Designed to turn current conditions, hourly shifts, 7-day forecasts, atmospheric
            details, and live radar into a calm, scannable interface that updates smoothly as you
            switch cities.
          </p>

          <div className="pt-2">
            <motion.button
              type="button"
              onClick={handleBackToForecast}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md transition-colors hover:bg-purple-500 sm:text-sm"
            >
              <span>Back to Forecast</span>
              <span aria-hidden="true">→</span>
            </motion.button>
          </div>
        </motion.div>
      </section>

      {/* Staggered Feature / Architecture Grid */}
      <section aria-label="Architecture Highlights" className="space-y-4">
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.35 }}
          className="flex items-center justify-between"
        >
          <h2 className="text-lg font-semibold tracking-tight sm:text-xl">How It’s Put Together</h2>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: "some" }}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-6"
        >
          {STACK_ITEMS.map((item) => {
            const IconComponent = item.icon;

            return (
              <motion.article
                key={item.title}
                variants={cardVariants}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className="bg-base-200/90 border-base-300/70 group rounded-2xl border p-5 shadow-sm transition-colors hover:border-purple-400/40 sm:p-6"
              >
                <div className="flex items-start gap-4">
                  <div className="bg-base-300/60 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105">
                    <IconComponent className={`h-5 w-5 ${item.accent}`} aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-white sm:text-base">{item.title}</h3>
                    <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                      {item.description}
                    </p>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </motion.div>
      </section>
    </main>
  );
}
