"use client";

import { Icon } from "@iconify/react";
import { motion } from "framer-motion";
import type { HourlyForecastSlot } from "@/app/api/weather/route";
import { getMeteoconsIcon } from "@/app/lib/meteocons";

interface HourlyForecastItemProps {
  item: HourlyForecastSlot;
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

function formatHourLabel(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString("en-US", {
    timeZone: "UTC",
    hour: "numeric",
  });
}

export default function HourlyForecastItem({ item }: HourlyForecastItemProps) {
  const hourLabel = formatHourLabel(item.dt);
  const weatherIcon = getMeteoconsIcon(item.conditionId, item.icon);

  return (
    <motion.div
      variants={itemVariants}
      whileHover={{ y: -2, transition: { duration: 0.15 } }}
      className="hover:bg-base-300/40 flex min-w-15 shrink-0 flex-col items-center justify-between gap-2.5 rounded-xl px-2 py-2 text-center transition-colors sm:min-w-16 lg:min-w-0 lg:flex-1"
    >
      <span className="text-xs font-normal whitespace-nowrap text-slate-300 sm:text-[13px]">
        {hourLabel}
      </span>

      <Icon
        icon={weatherIcon}
        aria-label={item.description || "Weather icon"}
        className="h-7 w-7 shrink-0 sm:h-8 sm:w-8 lg:h-9 lg:w-9"
      />

      <span className="text-xs font-semibold whitespace-nowrap text-white sm:text-sm">
        {Math.round(item.temp)}°C
      </span>
    </motion.div>
  );
}
