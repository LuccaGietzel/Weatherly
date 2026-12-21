"use client";

import { Icon } from "@iconify/react";
import { motion } from "framer-motion";
import type { WeeklyForecastDay } from "@/app/api/weather/route";
import { getMeteoconsIcon } from "@/app/lib/meteocons";

interface WeeklyForecastItemProps {
  item: WeeklyForecastDay;
}

const itemVariants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.18,
      ease: "easeOut" as const,
    },
  },
};

function formatDayAndDate(unixSeconds: number): { dayName: string; dateLabel: string } {
  const date = new Date(unixSeconds * 1000);
  const utcOptions: Intl.DateTimeFormatOptions = { timeZone: "UTC" };

  return {
    dayName: date.toLocaleDateString("en-US", { ...utcOptions, weekday: "short" }),
    dateLabel: date.toLocaleDateString("en-US", { ...utcOptions, month: "short", day: "numeric" }),
  };
}

export default function WeeklyForecastItem({ item }: WeeklyForecastItemProps) {
  const { dayName, dateLabel } = formatDayAndDate(item.dt);
  const weatherIcon = getMeteoconsIcon(item.conditionId, item.icon);

  return (
    <motion.div
      variants={itemVariants}
      whileHover={{ y: -2, transition: { duration: 0.15 } }}
      className="hover:bg-base-300/50 flex min-w-22 shrink-0 flex-col items-center justify-between gap-2 rounded-xl px-2 py-3 text-center transition-colors sm:min-w-24 lg:min-w-0 lg:flex-1"
    >
      <div className="flex flex-col items-center leading-tight">
        <span className="text-xs font-semibold text-white sm:text-sm">{dayName}</span>
        <span className="text-[11px] text-slate-400 sm:text-xs">{dateLabel}</span>
      </div>

      <Icon
        icon={weatherIcon}
        aria-label={item.description || "Weather icon"}
        className="h-9 w-9 shrink-0 sm:h-11 sm:w-11 lg:h-12 lg:w-12"
      />

      <div className="flex flex-col items-center gap-0.5">
        <span className="text-xs font-semibold text-white sm:text-sm">
          {item.highTemp}° <span className="font-normal text-slate-400">/ {item.lowTemp}°</span>
        </span>
        <span className="line-clamp-1 text-[11px] text-slate-300 capitalize sm:text-xs">
          {item.description}
        </span>
      </div>
    </motion.div>
  );
}
