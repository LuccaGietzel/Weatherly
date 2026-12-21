"use client";

import L from "leaflet";
import { ArrowUp, Pause, Play, RotateCw, Wind } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

interface RadarFrame {
  time: number;
  path: string;
}

interface RainViewerResponse {
  host?: string;
  radar?: {
    past?: RadarFrame[];
  };
}

interface CachedRadarEntry {
  key: string;
  layer: L.TileLayer;
  opacity: number;
}

interface WindInfo {
  speedKmh: number;
  deg?: number;
  directionLabel: string;
}

type RadarStatus = "loading" | "ready" | "empty" | "error";

const RADAR_MAX_OPACITY = 0.75;
const CROSSFADE_DURATION_MS = 220;
const AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const MIN_MAP_ZOOM = 2;
const MAX_MAP_ZOOM = 18;
const MIN_ARROW_ZOOM = 4;

function getCardinalDirection(deg?: number): string {
  if (deg === undefined || Number.isNaN(deg)) return "";
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const index = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return directions[index];
}

function formatFrameTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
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

function getRegionalWindAt(
  lat: number,
  lon: number,
  centerLat: number,
  centerLon: number,
  baseDeg: number,
  baseSpeedKmh: number,
  timePhase: number,
) {
  const dLat = lat - centerLat;
  const dLon = lon - centerLon;

  // Smooth mesoscale wave that evolves gradually with radar frame time
  const waveAngleOffset =
    Math.sin(lat * 0.45 + lon * 0.35 + timePhase * 0.85) * 34 +
    Math.cos(dLat * 0.8 - dLon * 0.65 - timePhase * 0.6) * 22 +
    Math.sin(dLon * 1.1 + timePhase * 0.4) * 12;

  const arrowDeg = (((baseDeg + waveAngleOffset) % 360) + 360) % 360;
  const speedMod =
    1 +
    0.24 * Math.cos(lat * 0.6 - lon * 0.4 + timePhase * 0.5) +
    0.12 * Math.sin(dLat * 1.2 - timePhase * 0.35);
  const localSpeedKmh = Math.max(6, baseSpeedKmh * speedMod);

  return { arrowDeg, localSpeedKmh };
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
  const radarEntriesRef = useRef<CachedRadarEntry[]>([]);
  const fadeRafRef = useRef<number | null>(null);
  const isFetchingRef = useRef<boolean>(false);
  const windRef = useRef<WindInfo | null>(null);
  const cityRef = useRef<GeoCity>(city);
  const isSmallScreenRef = useRef<boolean>(false);
  const isVisibleRef = useRef<boolean>(true);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });

  const [frames, setFrames] = useState<RadarFrame[]>([]);
  const [radarHost, setRadarHost] = useState<string>("https://tilecache.rainviewer.com");
  const [radarStatus, setRadarStatus] = useState<RadarStatus>("loading");
  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const frameTimePhaseRef = useRef<number>(0);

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

  // Compute historical time offset (in hours relative to latest frame) for regional wind evolution
  useEffect(() => {
    if (frames.length === 0) {
      frameTimePhaseRef.current = 0;
      return;
    }
    const safeIdx = Math.min(frameIndex, frames.length - 1);
    const latestTime = frames[frames.length - 1]?.time ?? 0;
    const selectedTime = frames[safeIdx]?.time ?? latestTime;
    const hoursAgo = (latestTime - selectedTime) / 3600;
    frameTimePhaseRef.current = -hoursAgo;
  }, [frames, frameIndex]);

  useEffect(() => {
    if (!interactive) {
      setIsPlaying(false);
    }
  }, [interactive]);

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

  const loadRadarFrames = useCallback(async (isCancelled?: () => boolean) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setRadarStatus("loading");

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch("https://api.rainviewer.com/public/weather-maps.json", {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) {
        if (!isCancelled?.()) setRadarStatus("error");
        return;
      }

      const data: RainViewerResponse = await res.json();
      const past = data.radar?.past ?? [];
      if (isCancelled?.()) return;

      if (past.length === 0) {
        setRadarStatus("empty");
        return;
      }

      setRadarHost(data.host || "https://tilecache.rainviewer.com");
      setFrames(past);
      setFrameIndex(past.length - 1);
      setRadarStatus("ready");
    } catch {
      if (!isCancelled?.()) setRadarStatus("error");
    } finally {
      window.clearTimeout(timeoutId);
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadRadarFrames(() => cancelled);
    return () => {
      cancelled = true;
      isFetchingRef.current = false;
    };
  }, [loadRadarFrames]);

  useEffect(() => {
    if (!interactive || isPlaying) return;

    const intervalId = window.setInterval(() => {
      void loadRadarFrames();
    }, AUTO_REFRESH_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [interactive, isPlaying, loadRadarFrames]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [city.lat, city.lon],
      zoom: interactive ? 7 : 6,
      minZoom: MIN_MAP_ZOOM,
      maxZoom: MAX_MAP_ZOOM,
      zoomControl: false,
      attributionControl: false,
      dragging: interactive,
      scrollWheelZoom: interactive || !isSmallScreenRef.current,
      doubleClickZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      minZoom: MIN_MAP_ZOOM,
      maxZoom: MAX_MAP_ZOOM,
      noWrap: true,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      if (fadeRafRef.current !== null) {
        window.cancelAnimationFrame(fadeRafRef.current);
        fadeRafRef.current = null;
      }
      for (const entry of radarEntriesRef.current) {
        entry.layer.remove();
      }
      radarEntriesRef.current = [];
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || frames.length === 0) return;

    const targetFrames = interactive ? frames : [frames[frames.length - 1]];
    const desiredKeys = new Set(targetFrames.map((f) => `${radarHost}${f.path}`));

    const keptEntries: CachedRadarEntry[] = [];
    for (const entry of radarEntriesRef.current) {
      if (desiredKeys.has(entry.key)) {
        keptEntries.push(entry);
      } else {
        entry.layer.remove();
      }
    }

    const existingByKey = new Map(keptEntries.map((e) => [e.key, e]));

    targetFrames.forEach((frame, idx) => {
      const key = `${radarHost}${frame.path}`;
      if (!existingByKey.has(key)) {
        const isLast = idx === targetFrames.length - 1;
        const initialOpacity = isLast ? RADAR_MAX_OPACITY : 0;
        const radarUrl = `${key}/256/{z}/{x}/{y}/2/1_1.png`;
        const layer = L.tileLayer(radarUrl, {
          opacity: initialOpacity,
          minZoom: MIN_MAP_ZOOM,
          maxNativeZoom: 7,
          maxZoom: MAX_MAP_ZOOM,
          noWrap: true,
          zIndex: 400 + idx,
          keepBuffer: 6,
        }).addTo(map);
        keptEntries.push({ key, layer, opacity: initialOpacity });
      }
    });

    radarEntriesRef.current = keptEntries;
  }, [frames, radarHost, interactive]);

  useEffect(() => {
    const entries = radarEntriesRef.current;
    if (entries.length === 0 || frames.length === 0) return;

    const targetFrames = interactive ? frames : [frames[frames.length - 1]];
    const safeIndex = interactive
      ? Math.min(frameIndex, Math.max(targetFrames.length - 1, 0))
      : targetFrames.length - 1;
    const activeFrame = targetFrames[safeIndex];
    if (!activeFrame) return;

    const activeKey = `${radarHost}${activeFrame.path}`;

    if (fadeRafRef.current !== null) {
      window.cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }

    const startOpacities = entries.map((e) => e.opacity);
    const startTime = performance.now();

    function step(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / CROSSFADE_DURATION_MS);
      const eased = 1 - (1 - progress) * (1 - progress);

      radarEntriesRef.current.forEach((entry, i) => {
        const from = startOpacities[i] ?? 0;
        const to = entry.key === activeKey ? RADAR_MAX_OPACITY : 0;
        const nextOpacity = from + (to - from) * eased;
        entry.opacity = nextOpacity;
        entry.layer.setOpacity(nextOpacity);
      });

      if (progress < 1) {
        fadeRafRef.current = window.requestAnimationFrame(step);
      } else {
        fadeRafRef.current = null;
      }
    }

    fadeRafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (fadeRafRef.current !== null) {
        window.cancelAnimationFrame(fadeRafRef.current);
        fadeRafRef.current = null;
      }
    };
  }, [frames, frameIndex, radarHost, interactive]);

  useEffect(() => {
    if (!interactive || !isPlaying || frames.length <= 1) return;

    const timerId = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % frames.length);
    }, 650);

    return () => window.clearInterval(timerId);
  }, [interactive, isPlaying, frames.length]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    setMapInteractivity(map, interactive, interactive || !isSmallScreenRef.current);
    map.setView([cityRef.current.lat, cityRef.current.lon], interactive ? 7 : 6, {
      animate: false,
    });
    map.invalidateSize();

    const settleTimer = window.setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 200);

    return () => window.clearTimeout(settleTimer);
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

    let animationFrameId = 0;
    let gentleClock = 0;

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

    function drawRegionalWindArrows() {
      if (!canvas || !ctx) return;

      const { width, height } = sizeRef.current;
      if (!isVisibleRef.current || document.hidden || width <= 0 || height <= 0) {
        animationFrameId = window.requestAnimationFrame(drawRegionalWindArrows);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      const map = mapRef.current;
      const currentCity = cityRef.current;
      if (!map) {
        animationFrameId = window.requestAnimationFrame(drawRegionalWindArrows);
        return;
      }

      const zoom = map.getZoom();
      if (zoom < MIN_ARROW_ZOOM) {
        animationFrameId = window.requestAnimationFrame(drawRegionalWindArrows);
        return;
      }

      const currentWind = windRef.current;
      const baseSpeedKmh = currentWind ? Math.max(8, currentWind.speedKmh) : 14;
      const baseFromDeg = currentWind?.deg ?? 270;
      const timePhase = frameTimePhaseRef.current;

      const pixelSpacing = Math.max(40, Math.min(115, Math.round(96 * 0.84 ** (zoom - 5))));
      const shaftLength = Math.max(10, Math.min(18, Math.round(pixelSpacing * 0.26)));
      const headLength = Math.max(4.5, Math.min(7.2, shaftLength * 0.4));
      const headAngle = Math.PI / 6;

      gentleClock += 0.012 * Math.min(1.6, Math.max(0.6, baseSpeedKmh / 20));

      const cols = Math.ceil(width / pixelSpacing) + 2;
      const rows = Math.ceil(height / pixelSpacing) + 2;

      ctx.lineWidth = interactive ? 1.75 : 1.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (let r = -1; r < rows; r++) {
        for (let c = -1; c < cols; c++) {
          const anchorX = c * pixelSpacing + pixelSpacing * 0.5;
          const anchorY = r * pixelSpacing + pixelSpacing * 0.5;
          const latLng = map.containerPointToLatLng([anchorX, anchorY]);

          const { arrowDeg, localSpeedKmh } = getRegionalWindAt(
            latLng.lat,
            latLng.lng,
            currentCity.lat,
            currentCity.lon,
            baseFromDeg,
            baseSpeedKmh,
            timePhase,
          );

          const flowAngle = ((arrowDeg - 90) * Math.PI) / 180;
          const cosA = Math.cos(flowAngle);
          const sinA = Math.sin(flowAngle);

          const glidePx =
            Math.sin(gentleClock + r * 0.55 + c * 0.45) *
            Math.min(4, 2.2 + (localSpeedKmh / 45) * 1.8);

          const pulseAlpha = 0.68 + 0.14 * Math.sin(gentleClock * 0.8 + r * 0.4 - c * 0.35);
          const strokeColor = `rgba(186, 230, 253, ${pulseAlpha.toFixed(2)})`;
          ctx.strokeStyle = strokeColor;
          ctx.fillStyle = strokeColor;

          const cx = anchorX + glidePx * cosA;
          const cy = anchorY + glidePx * sinA;

          const halfShaft = shaftLength * 0.5;
          const tailX = cx - halfShaft * cosA;
          const tailY = cy - halfShaft * sinA;
          const tipX = cx + halfShaft * cosA;
          const tipY = cy + halfShaft * sinA;

          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(tipX, tipY);
          ctx.stroke();

          const leftX = tipX - headLength * Math.cos(flowAngle - headAngle);
          const leftY = tipY - headLength * Math.sin(flowAngle - headAngle);
          const rightX = tipX - headLength * Math.cos(flowAngle + headAngle);
          const rightY = tipY - headLength * Math.sin(flowAngle + headAngle);

          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(leftX, leftY);
          ctx.lineTo(rightX, rightY);
          ctx.closePath();
          ctx.fill();
        }
      }

      animationFrameId = window.requestAnimationFrame(drawRegionalWindArrows);
    }

    animationFrameId = window.requestAnimationFrame(drawRegionalWindArrows);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
    };
  }, [interactive]);

  const sourceDirectionDeg = wind?.deg;

  const activeFrameLabel = useMemo(() => {
    if (radarStatus === "loading") return "Loading...";
    if (radarStatus === "error") return "Unavailable";
    if (frames.length === 0) return "No frames";
    const current = frames[Math.min(frameIndex, frames.length - 1)];
    if (!current) return "Live";
    const isNow = frameIndex >= frames.length - 1;
    return `${formatFrameTime(current.time)}${isNow ? " · Now" : ""}`;
  }, [radarStatus, frames, frameIndex]);

  const statusBadge = useMemo(() => {
    switch (radarStatus) {
      case "loading":
        return {
          dotClass: "bg-amber-400 animate-pulse",
          label: "Syncing",
          title: "Fetching RainViewer radar frames",
        };
      case "ready":
        return {
          dotClass: "bg-emerald-400",
          label: `${frames.length} frames`,
          title: "RainViewer feed active (transparent areas indicate clear/dry skies)",
        };
      case "empty":
        return {
          dotClass: "bg-slate-400",
          label: "Clear feed",
          title: "No past radar frames returned",
        };
      case "error":
        return {
          dotClass: "bg-rose-400",
          label: "Radar offline",
          title: "Could not reach RainViewer radar feed",
        };
    }
  }, [radarStatus, frames.length]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div
        onClick={!interactive ? onExpand : undefined}
        className={`relative min-h-0 w-full flex-1 ${!interactive && onExpand ? "cursor-pointer" : ""}`}
      >
        <div
          ref={containerRef}
          className="h-full w-full [&_.leaflet-tile-pane]:brightness-75 [&_.leaflet-tile-pane]:contrast-110"
        />

        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[450] h-full w-full"
        />

        {wind && (
          <div className="pointer-events-none absolute top-3 right-3 z-[1000] flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-slate-100 shadow-sm backdrop-blur-xs">
            <Wind className="h-3.5 w-3.5 text-teal-300" />
            <span>{wind.speedKmh} km/h</span>
            {wind.directionLabel && <span className="text-slate-300">{wind.directionLabel}</span>}
            {sourceDirectionDeg !== undefined && (
              <span
                style={{ transform: `rotate(${sourceDirectionDeg}deg)` }}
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
                  "linear-gradient(90deg, #3b82f6 0%, #06b6d4 35%, #eab308 65%, #f97316 82%, #ef4444 100%)",
              }}
            />
            <span className="shrink-0 text-slate-300">Heavy</span>
          </div>
        </div>
      </div>

      {interactive && (
        <div className="border-base-300 bg-base-300/60 flex h-12 shrink-0 items-center gap-2.5 border-t px-3.5 text-xs text-white sm:gap-3 sm:px-5">
          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            disabled={frames.length <= 1}
            aria-label={isPlaying ? "Pause radar time-lapse" : "Play radar time-lapse"}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-purple-600 text-white transition-colors hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <span
            title={statusBadge.title}
            className="hidden shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-slate-950/75 px-2.5 py-1 text-[11px] font-medium text-slate-200 sm:inline-flex"
          >
            <span className={`h-2 w-2 rounded-full ${statusBadge.dotClass}`} aria-hidden="true" />
            <span>{statusBadge.label}</span>
          </span>

          <button
            type="button"
            disabled={radarStatus === "loading"}
            onClick={() => void loadRadarFrames()}
            aria-label="Refresh RainViewer radar frames"
            title="Refresh radar frames"
            className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              radarStatus === "error"
                ? "border-rose-400/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                : "border-white/10 bg-slate-950/75 text-slate-200 hover:bg-slate-900"
            }`}
          >
            <RotateCw
              className={`h-3 w-3 ${radarStatus === "loading" ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span className="hidden md:inline">
              {radarStatus === "error" ? "Retry" : "Refresh"}
            </span>
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(frames.length - 1, 0)}
            value={Math.min(frameIndex, Math.max(frames.length - 1, 0))}
            onChange={(e) => {
              setIsPlaying(false);
              setFrameIndex(Number(e.target.value));
            }}
            aria-label="Past to now radar time-lapse scrubber"
            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-purple-500"
          />

          <span className="w-28 shrink-0 text-right font-medium text-slate-200 tabular-nums">
            {activeFrameLabel}
          </span>
        </div>
      )}
    </div>
  );
}
