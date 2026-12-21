"use client";

import L from "leaflet";
import { ArrowUp, Wind } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { GeoCity } from "@/app/api/cities/route";
import type { WeatherSummary } from "@/app/api/weather/route";
import { useCityWeather } from "@/app/hooks/useCityWeather";

interface WeatherRadarMapProps {
  city: GeoCity;
  weather?: WeatherSummary | null;
  interactive?: boolean;
  onExpand?: () => void;
}

interface RainViewerResponse {
  host?: string;
  radar?: {
    past?: Array<{ time: number; path: string }>;
  };
}

interface WindInfo {
  speedKmh: number;
  deg?: number;
  directionLabel: string;
}

function getCardinalDirection(deg?: number): string {
  if (deg === undefined || Number.isNaN(deg)) return "";
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const index = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return directions[index];
}

function setMapInteractivity(map: L.Map, allowDragAndZoom: boolean, allowScrollWheel: boolean) {
  if (allowDragAndZoom) {
    map.dragging.enable();
    map.doubleClickZoom.enable();
    map.boxZoom.enable();
    map.keyboard.enable();
  } else {
    map.dragging.disable();
    map.doubleClickZoom.disable();
    map.boxZoom.disable();
    map.keyboard.disable();
  }

  if (allowScrollWheel) {
    map.scrollWheelZoom.enable();
  } else {
    map.scrollWheelZoom.disable();
  }
}

export default function WeatherRadarMap({
  city,
  weather: propWeather,
  interactive = false,
  onExpand,
}: WeatherRadarMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const windRef = useRef<WindInfo | null>(null);
  const cityRef = useRef<GeoCity>(city);
  const isSmallScreenRef = useRef<boolean>(false);
  const isVisibleRef = useRef<boolean>(true);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });

  const { weather: sharedWeather } = useCityWeather(city);
  const effectiveWeather = propWeather !== undefined ? propWeather : sharedWeather;

  const wind: WindInfo | null = useMemo(() => {
    if (!effectiveWeather || typeof effectiveWeather.windSpeed !== "number") return null;
    return {
      speedKmh: Math.round(effectiveWeather.windSpeed * 3.6),
      deg: effectiveWeather.windDeg,
      directionLabel: getCardinalDirection(effectiveWeather.windDeg),
    };
  }, [effectiveWeather]);

  useEffect(() => {
    windRef.current = wind;
  }, [wind]);

  useEffect(() => {
    cityRef.current = city;
  }, [city]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const syncBreakpoint = () => {
      isSmallScreenRef.current = mq.matches;
      if (mapRef.current) {
        setMapInteractivity(mapRef.current, interactive, interactive || !mq.matches);
      }
    };

    syncBreakpoint();
    mq.addEventListener("change", syncBreakpoint);
    return () => mq.removeEventListener("change", syncBreakpoint);
  }, [interactive]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [city.lat, city.lon],
      zoom: interactive ? 7 : 6,
      zoomControl: false,
      attributionControl: false,
      dragging: interactive,
      scrollWheelZoom: interactive || !isSmallScreenRef.current,
      doubleClickZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    let cancelled = false;

    async function attachLatestRadar() {
      try {
        const res = await fetch("https://api.rainviewer.com/public/weather-maps.json");
        if (!res.ok || cancelled || !mapRef.current) return;

        const data: RainViewerResponse = await res.json();
        const latestFrame = data.radar?.past?.at(-1);
        if (!data.host || !latestFrame?.path) return;

        const radarUrl = `${data.host}${latestFrame.path}/256/{z}/{x}/{y}/0/1_1.png`;
        L.tileLayer(radarUrl, {
          opacity: 0.65,
          maxNativeZoom: 7,
          zIndex: 10,
        }).addTo(mapRef.current);
      } catch {
        // Keep base map and marker if radar tiles fail
      }
    }

    attachLatestRadar();

    return () => {
      cancelled = true;
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    setMapInteractivity(map, interactive, interactive || !isSmallScreenRef.current);
    map.setZoom(interactive ? 7 : 6, { animate: false });
    map.invalidateSize();
  }, [interactive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    map.setView([city.lat, city.lon], map.getZoom(), { animate: false });

    const pinIcon = L.divIcon({
      className: "weather-radar-pin",
      html: `
        <div style="display:flex;align-items:center;gap:6px;transform:translate(-50%,-50%);white-space:nowrap;">
          <span style="display:inline-block;width:12px;height:12px;border-radius:9999px;background:#8b5cf6;border:2.5px solid #ffffff;box-shadow:0 0 8px rgba(139,92,246,0.8);"></span>
          <span style="padding:2px 8px;border-radius:9999px;background:rgba(15,23,42,0.88);color:#ffffff;font-size:11px;font-weight:600;border:1px solid rgba(148,163,184,0.35);">${city.name}</span>
        </div>
      `,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    if (!markerRef.current) {
      markerRef.current = L.marker([city.lat, city.lon], {
        icon: pinIcon,
        interactive: false,
      }).addTo(map);
    } else {
      markerRef.current.setLatLng([city.lat, city.lon]);
      markerRef.current.setIcon(pinIcon);
    }
  }, [city.lat, city.lon, city.name]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (interactive) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let animationFrameId = 0;
    let phase = 0;

    function resizeCanvas() {
      if (!canvas || !container) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = container.clientWidth;
      const height = container.clientHeight;
      sizeRef.current = { width, height };
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resizeCanvas();
    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(container);

    const latStep = 0.5;
    const lonStep = 0.7;
    const gridRadiusLat = 5;
    const gridRadiusLon = 7;
    const streamLength = 66;
    const waveAmplitude = 4;
    const waveFrequency = 0.055;
    const steps = 12;

    function drawWindWaves() {
      if (!canvas || !ctx) return;

      const { width, height } = sizeRef.current;
      if (!isVisibleRef.current || document.hidden || width <= 0 || height <= 0) {
        animationFrameId = window.requestAnimationFrame(drawWindWaves);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      const map = mapRef.current;
      const currentCity = cityRef.current;
      if (!map) {
        animationFrameId = window.requestAnimationFrame(drawWindWaves);
        return;
      }

      const currentWind = windRef.current;
      const effectiveSpeedKmh = currentWind ? Math.max(8, currentWind.speedKmh) : 14;
      const degValue = currentWind?.deg ?? 270;

      const blowDeg = (degValue + 180) % 360;
      const flowAngle = ((blowDeg - 90) * Math.PI) / 180;
      const cosA = Math.cos(flowAngle);
      const sinA = Math.sin(flowAngle);

      const speedFactor = Math.min(2.4, Math.max(0.5, effectiveSpeedKmh / 18));
      phase += 0.025 * speedFactor;

      const baseLat = Math.round(currentCity.lat / latStep) * latStep;
      const baseLon = Math.round(currentCity.lon / lonStep) * lonStep;

      ctx.strokeStyle = "rgba(186, 230, 253, 0.68)";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();

      for (let r = -gridRadiusLat; r <= gridRadiusLat; r++) {
        const anchorLat = baseLat + r * latStep;
        const rowShift = (phase * 42 + ((r * 23) % (streamLength + 36))) % (streamLength + 36);

        for (let c = -gridRadiusLon; c <= gridRadiusLon; c++) {
          const anchorLon = baseLon + c * lonStep;
          const pt = map.latLngToContainerPoint([anchorLat, anchorLon]);

          if (
            pt.x < -streamLength - 60 ||
            pt.x > width + streamLength + 60 ||
            pt.y < -streamLength - 60 ||
            pt.y > height + streamLength + 60
          ) {
            continue;
          }

          const alongOffset = rowShift - 20;
          const startX = pt.x + alongOffset * cosA;
          const startY = pt.y + alongOffset * sinA;

          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const localX = t * streamLength;
            const localY = Math.sin(localX * waveFrequency + r + c + phase * 2) * waveAmplitude;
            const px = startX + localX * cosA - localY * sinA;
            const py = startY + localX * sinA + localY * cosA;

            if (s === 0) {
              ctx.moveTo(px, py);
            } else {
              ctx.lineTo(px, py);
            }
          }
        }
      }

      ctx.stroke();
      animationFrameId = window.requestAnimationFrame(drawWindWaves);
    }

    animationFrameId = window.requestAnimationFrame(drawWindWaves);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
    };
  }, [interactive]);

  const blowDirectionDeg = wind?.deg !== undefined ? (wind.deg + 180) % 360 : undefined;

  return (
    <div
      onClick={!interactive ? onExpand : undefined}
      className={`relative h-full min-h-80 w-full md:min-h-96 lg:min-h-48 ${!interactive && onExpand ? "cursor-pointer" : ""}`}
    >
      <div
        ref={containerRef}
        className="h-full w-full [&_.leaflet-tile-pane]:brightness-75 [&_.leaflet-tile-pane]:contrast-110"
      />

      {!interactive && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[450] h-full w-full"
        />
      )}

      {wind && (
        <div className="pointer-events-none absolute top-3 right-3 z-[1000] flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-slate-100 shadow-sm backdrop-blur-xs">
          <Wind className="h-3.5 w-3.5 text-teal-300" />
          <span>{wind.speedKmh} km/h</span>
          {wind.directionLabel && <span className="text-slate-300">{wind.directionLabel}</span>}
          {blowDirectionDeg !== undefined && (
            <span
              style={{ transform: `rotate(${blowDirectionDeg}deg)` }}
              className="inline-flex items-center justify-center transition-transform duration-200 ease-out"
            >
              <ArrowUp className="h-3.5 w-3.5 text-purple-300" />
            </span>
          )}
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-3 bottom-2.5 z-[1000] flex items-center justify-center sm:bottom-3">
        <div className="flex w-full max-w-44 items-center gap-2 rounded-full border border-white/10 bg-slate-950/80 px-2 py-1 text-[10px] font-medium text-slate-200 backdrop-blur-xs sm:max-w-64 sm:gap-2.5 sm:px-3 sm:py-1.5 sm:text-[11px]">
          <span className="shrink-0 text-slate-300">Light</span>
          <div
            className="h-1.5 flex-1 rounded-full sm:h-2"
            style={{
              background:
                "linear-gradient(90deg, #22c55e 0%, #eab308 45%, #f97316 75%, #ef4444 100%)",
            }}
          />
          <span className="shrink-0 text-slate-300">Heavy</span>
        </div>
      </div>
    </div>
  );
}
