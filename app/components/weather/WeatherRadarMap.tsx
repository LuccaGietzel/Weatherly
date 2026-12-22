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
  onSelectCity?: (city: GeoCity) => void;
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

interface WindPoint {
  lat: number;
  lon: number;
  eastward: number;
  northward: number;
}

interface WindSnapshot {
  time: number;
  points: WindPoint[];
}

interface OpenMeteoHourlyWindResponse {
  hourly?: {
    time?: number[];
    wind_speed_10m?: number[];
    wind_direction_10m?: number[];
  };
}

interface ClickedMapWeather {
  lat: number;
  lon: number;
  x: number;
  y: number;
  cityName: string;
  resolvedCity?: GeoCity;
  tempC?: number;
  windKmh?: number;
  windDir?: string;
  loading: boolean;
  error?: boolean;
}

type RadarStatus = "loading" | "ready" | "empty" | "error";

const RADAR_MAX_OPACITY = 0.75;
const CROSSFADE_DURATION_MS = 220;
const AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const MIN_MAP_ZOOM = 2;
const MAX_MAP_ZOOM = 18;
const MIN_ARROW_ZOOM = 4;
const WIND_GRID_SIZE = 4;
const WIND_GRID_REFRESH_DELAY_MS = 400;
const WIND_HISTORY_REFRESH_INTERVAL_MS = 15 * 60 * 1000;
const MAX_MERCATOR_LATITUDE = 85.05112878;
const WORLD_BOUNDS: L.LatLngBoundsExpression = [
  [-MAX_MERCATOR_LATITUDE, -180],
  [MAX_MERCATOR_LATITUDE, 180],
];

function getCardinalDirection(deg?: number): string {
  if (deg === undefined || Number.isNaN(deg)) return "";
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const index = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return directions[index];
}

function getWindFlowDirection(deg?: number): number | undefined {
  if (typeof deg !== "number" || !Number.isFinite(deg)) return undefined;
  return (((deg + 180) % 360) + 360) % 360;
}

function getMinimumWorldZoom(width: number, height: number): number {
  const requiredWorldSize = Math.max(width, height);
  return Math.max(MIN_MAP_ZOOM, Math.ceil(Math.log2(requiredWorldSize / 256)));
}

function getWindGridCoordinates(map: L.Map): Array<{ lat: number; lon: number }> {
  const bounds = map.getBounds();
  const south = Math.max(bounds.getSouth(), -MAX_MERCATOR_LATITUDE);
  const north = Math.min(bounds.getNorth(), MAX_MERCATOR_LATITUDE);
  const west = Math.max(bounds.getWest(), -180);
  const east = Math.min(bounds.getEast(), 180);
  const coordinates: Array<{ lat: number; lon: number }> = [];

  for (let row = 0; row < WIND_GRID_SIZE; row++) {
    for (let column = 0; column < WIND_GRID_SIZE; column++) {
      const rowProgress = row / (WIND_GRID_SIZE - 1);
      const columnProgress = column / (WIND_GRID_SIZE - 1);
      coordinates.push({
        lat: south + (north - south) * rowProgress,
        lon: west + (east - west) * columnProgress,
      });
    }
  }

  return coordinates;
}

function interpolateWindDirection(
  lat: number,
  lon: number,
  windGrid: WindPoint[],
): { directionDeg: number; speedKmh: number } | undefined {
  if (windGrid.length === 0) return undefined;

  const latitudeScale = Math.cos((lat * Math.PI) / 180);
  let totalWeight = 0;
  let eastward = 0;
  let northward = 0;

  for (const point of windGrid) {
    const latitudeDistance = point.lat - lat;
    const longitudeDistance = (point.lon - lon) * latitudeScale;
    const distanceSquared =
      latitudeDistance * latitudeDistance + longitudeDistance * longitudeDistance;

    if (distanceSquared < 1e-12) {
      eastward = point.eastward;
      northward = point.northward;
      totalWeight = 1;
      break;
    }

    const weight = 1 / distanceSquared;
    eastward += point.eastward * weight;
    northward += point.northward * weight;
    totalWeight += weight;
  }

  if (totalWeight === 0) return undefined;

  const eastwardSpeed = eastward / totalWeight;
  const northwardSpeed = northward / totalWeight;
  const speedKmh = Math.hypot(eastwardSpeed, northwardSpeed);
  if (speedKmh < 0.5) return undefined;

  return {
    directionDeg: ((Math.atan2(eastwardSpeed, northwardSpeed) * 180) / Math.PI + 360) % 360,
    speedKmh,
  };
}

function getWindGridAtFrame(
  history: WindSnapshot[],
  frames: RadarFrame[],
  selectedIndex: number,
): WindPoint[] {
  if (history.length === 0) return [];
  if (frames.length === 0) return history[history.length - 1]?.points ?? [];

  const frame = frames[Math.min(Math.max(selectedIndex, 0), frames.length - 1)];
  if (!frame) return history[history.length - 1]?.points ?? [];

  const first = history[0];
  const last = history[history.length - 1];

  if (frame.time >= first.time && frame.time <= last.time) {
    if (frame.time === first.time) return first.points;
    if (frame.time === last.time) return last.points;

    for (let i = 1; i < history.length; i++) {
      const before = history[i - 1];
      const after = history[i];
      if (frame.time <= after.time) {
        const span = Math.max(1, after.time - before.time);
        const progress = (frame.time - before.time) / span;
        return before.points.map((pt, idx) => {
          const next = after.points[idx];
          if (!next) return pt;
          return {
            ...pt,
            eastward: pt.eastward + (next.eastward - pt.eastward) * progress,
            northward: pt.northward + (next.northward - pt.northward) * progress,
          };
        });
      }
    }
  }

  const frameRatio = frames.length > 1 ? selectedIndex / (frames.length - 1) : 1;
  const mappedIndex = Math.min(
    history.length - 1,
    Math.max(0, Math.round(frameRatio * (history.length - 1))),
  );
  return history[mappedIndex]?.points ?? last.points;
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

export default function WeatherRadarMap({
  city,
  weather: propWeather,
  interactive = false,
  onExpand,
  onSelectCity,
}: WeatherRadarMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const radarEntriesRef = useRef<CachedRadarEntry[]>([]);
  const previousFrameIndexRef = useRef<number | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const isFetchingRef = useRef<boolean>(false);
  const windGridRef = useRef<WindPoint[]>([]);
  const windHistoryRef = useRef<WindSnapshot[]>([]);
  const fallbackWindRef = useRef<WindInfo | null>(null);
  const cityRef = useRef<GeoCity>(city);
  const isSmallScreenRef = useRef<boolean>(false);
  const isVisibleRef = useRef<boolean>(true);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });

  const [frames, setFrames] = useState<RadarFrame[]>([]);
  const [radarHost, setRadarHost] = useState<string>("https://tilecache.rainviewer.com");
  const [radarStatus, setRadarStatus] = useState<RadarStatus>("loading");
  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [windRevision, setWindRevision] = useState<number>(0);
  const [selectedWind, setSelectedWind] = useState<{
    directionDeg: number;
    speedKmh: number;
  } | null>(null);
  const [clickedPoint, setClickedPoint] = useState<ClickedMapWeather | null>(null);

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
    fallbackWindRef.current = wind;
  }, [wind]);

  useEffect(() => {
    cityRef.current = city;
  }, [city]);

  useEffect(() => {
    if (!interactive) {
      setIsPlaying(false);
      setClickedPoint(null);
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
      minZoom: getMinimumWorldZoom(el.clientWidth, el.clientHeight),
      maxZoom: MAX_MAP_ZOOM,
      maxBounds: WORLD_BOUNDS,
      maxBoundsViscosity: 1,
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

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
      map.setMinZoom(getMinimumWorldZoom(el.clientWidth, el.clientHeight));
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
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
    if (!map || !interactive) return;

    const handleMapClick = async (e: L.LeafletMouseEvent) => {
      const clickLat = e.latlng.lat;
      const clickLon = e.latlng.lng;
      const { x, y } = e.containerPoint;
      const fallbackLabel = `${clickLat.toFixed(2)}°, ${clickLon.toFixed(2)}°`;

      setClickedPoint({
        lat: clickLat,
        lon: clickLon,
        x,
        y,
        cityName: fallbackLabel,
        loading: true,
      });

      let targetLat = clickLat;
      let targetLon = clickLon;
      let resolvedName = fallbackLabel;
      let resolvedCity: GeoCity | undefined;

      try {
        const nomUrl = new URL("https://nominatim.openstreetmap.org/reverse");
        nomUrl.searchParams.set("format", "jsonv2");
        nomUrl.searchParams.set("lat", clickLat.toFixed(5));
        nomUrl.searchParams.set("lon", clickLon.toFixed(5));
        nomUrl.searchParams.set("zoom", "10");

        const nomRes = await fetch(nomUrl.toString(), {
          headers: { Accept: "application/json" },
        });
        if (nomRes.ok) {
          const nomData = await nomRes.json();
          const addr = nomData?.address ?? {};
          const placeName =
            addr.city ||
            addr.town ||
            addr.municipality ||
            addr.village ||
            addr.county ||
            (typeof nomData?.name === "string" && nomData.name) ||
            (typeof nomData?.display_name === "string"
              ? nomData.display_name.split(",")[0]?.trim()
              : "");

          const cityLat =
            typeof nomData?.lat === "string" || typeof nomData?.lat === "number"
              ? Number(nomData.lat)
              : clickLat;
          const cityLon =
            typeof nomData?.lon === "string" || typeof nomData?.lon === "number"
              ? Number(nomData.lon)
              : clickLon;

          if (placeName && Number.isFinite(cityLat) && Number.isFinite(cityLon)) {
            resolvedName = placeName;
            targetLat = cityLat;
            targetLon = cityLon;
            resolvedCity = {
              id: nomData?.place_id ?? `${cityLat.toFixed(4)},${cityLon.toFixed(4)}`,
              name: placeName,
              state: addr.state ?? addr.region ?? "",
              country: addr.country_code ? String(addr.country_code).toUpperCase() : "",
              lat: cityLat,
              lon: cityLon,
            } as GeoCity;
          }
        }
      } catch {
        // Keep coordinate label if reverse lookup is unavailable
      }

      try {
        const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
        weatherUrl.searchParams.set("latitude", targetLat.toFixed(4));
        weatherUrl.searchParams.set("longitude", targetLon.toFixed(4));
        weatherUrl.searchParams.set("current", "temperature_2m,wind_speed_10m,wind_direction_10m");

        const weatherRes = await fetch(weatherUrl.toString());
        if (!weatherRes.ok) {
          throw new Error(`Open-Meteo returned ${weatherRes.status}`);
        }

        const weatherData = await weatherRes.json();
        const current = weatherData?.current;
        const tempC =
          typeof current?.temperature_2m === "number"
            ? Math.round(current.temperature_2m)
            : undefined;
        const windKmh =
          typeof current?.wind_speed_10m === "number"
            ? Math.round(current.wind_speed_10m)
            : undefined;
        const windDir = getCardinalDirection(current?.wind_direction_10m);

        setClickedPoint((prev) =>
          prev && Math.abs(prev.lat - clickLat) < 1e-6 && Math.abs(prev.lon - clickLon) < 1e-6
            ? {
                ...prev,
                lat: targetLat,
                lon: targetLon,
                cityName: resolvedName,
                resolvedCity,
                tempC,
                windKmh,
                windDir,
                loading: false,
                error: false,
              }
            : prev,
        );
      } catch {
        setClickedPoint((prev) =>
          prev && Math.abs(prev.lat - clickLat) < 1e-6 && Math.abs(prev.lon - clickLon) < 1e-6
            ? {
                ...prev,
                lat: targetLat,
                lon: targetLon,
                cityName: resolvedName,
                resolvedCity,
                loading: false,
                error: true,
              }
            : prev,
        );
      }
    };

    map.on("click", handleMapClick);
    return () => {
      map.off("click", handleMapClick);
    };
  }, [interactive]);

  // Fetch hourly wind history for the visible 4x4 grid
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    let refreshTimeout: number | undefined;
    let requestController: AbortController | undefined;
    let cancelled = false;

    async function loadWindGrid() {
      requestController?.abort();
      const controller = new AbortController();
      requestController = controller;
      const currentMap = mapRef.current;
      if (!currentMap) return;

      const coordinates = getWindGridCoordinates(currentMap);
      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.searchParams.set("latitude", coordinates.map(({ lat }) => lat.toFixed(4)).join(","));
      url.searchParams.set("longitude", coordinates.map(({ lon }) => lon.toFixed(4)).join(","));
      url.searchParams.set("hourly", "wind_speed_10m,wind_direction_10m");
      url.searchParams.set("past_hours", "4");
      url.searchParams.set("forecast_hours", "1");
      url.searchParams.set("timezone", "UTC");
      url.searchParams.set("timeformat", "unixtime");

      try {
        const response = await fetch(url.toString(), { signal: controller.signal });
        if (!response.ok) return;

        const responseData: OpenMeteoHourlyWindResponse | OpenMeteoHourlyWindResponse[] =
          await response.json();
        const locations = Array.isArray(responseData) ? responseData : [responseData];
        const timeValues = locations[0]?.hourly?.time;
        if (!timeValues || timeValues.length === 0) return;

        const snapshots: WindSnapshot[] = timeValues
          .map((time, timeIndex) => {
            if (!Number.isFinite(time)) return null;

            const points: WindPoint[] = [];
            locations.forEach((location, index) => {
              const coordinate = coordinates[index];
              const hourly = location.hourly;
              const sampleTime = hourly?.time?.[timeIndex];
              const speedKmh = hourly?.wind_speed_10m?.[timeIndex];
              const rawDeg = hourly?.wind_direction_10m?.[timeIndex];

              if (
                !coordinate ||
                sampleTime !== time ||
                typeof speedKmh !== "number" ||
                !Number.isFinite(speedKmh)
              ) {
                return;
              }

              const clampedSpeed = Math.max(0, speedKmh);
              const flowDirectionDeg = clampedSpeed >= 0.5 ? getWindFlowDirection(rawDeg) : 0;
              if (clampedSpeed >= 0.5 && flowDirectionDeg === undefined) return;

              const radians = ((flowDirectionDeg ?? 0) * Math.PI) / 180;
              points.push({
                ...coordinate,
                eastward: clampedSpeed * Math.sin(radians),
                northward: clampedSpeed * Math.cos(radians),
              });
            });

            return points.length > 0 ? { time, points } : null;
          })
          .filter((snapshot): snapshot is WindSnapshot => snapshot !== null);

        if (cancelled || controller.signal.aborted || snapshots.length === 0) return;
        windHistoryRef.current = snapshots;
        setWindRevision((n) => n + 1);
      } catch {
        // Keep existing wind history on transient errors
      }
    }

    function scheduleWindGridRefresh() {
      if (refreshTimeout !== undefined) window.clearTimeout(refreshTimeout);
      refreshTimeout = window.setTimeout(() => {
        void loadWindGrid();
      }, WIND_GRID_REFRESH_DELAY_MS);
    }

    map.on("moveend zoomend", scheduleWindGridRefresh);
    void loadWindGrid();
    const historyRefreshInterval = window.setInterval(
      () => void loadWindGrid(),
      WIND_HISTORY_REFRESH_INTERVAL_MS,
    );

    return () => {
      cancelled = true;
      if (refreshTimeout !== undefined) window.clearTimeout(refreshTimeout);
      window.clearInterval(historyRefreshInterval);
      requestController?.abort();
      map.off("moveend zoomend", scheduleWindGridRefresh);
    };
  }, []);

  useEffect(() => {
    const history = windHistoryRef.current;
    const selectedIndex = interactive
      ? Math.min(frameIndex, Math.max(frames.length - 1, 0))
      : Math.max(frames.length - 1, 0);

    if (history.length === 0) {
      windGridRef.current = [];
      setSelectedWind(null);
      return;
    }

    const grid = getWindGridAtFrame(history, frames, selectedIndex);
    windGridRef.current = grid;
    setSelectedWind(interpolateWindDirection(city.lat, city.lon, grid) ?? null);
  }, [frames, frameIndex, interactive, city.lat, city.lon, windRevision]);

  useEffect(() => {
    const map = mapRef.current;
    if (frames.length === 0) {
      previousFrameIndexRef.current = null;
      return;
    }
    if (!map) return;

    const selectedIndex = interactive ? Math.min(frameIndex, frames.length - 1) : frames.length - 1;
    const previousIndex = previousFrameIndexRef.current;
    previousFrameIndexRef.current = selectedIndex;
    const targetFrames: RadarFrame[] = [];

    if (
      interactive &&
      previousIndex !== null &&
      previousIndex !== selectedIndex &&
      frames[previousIndex]
    ) {
      targetFrames.push(frames[previousIndex]);
    }
    targetFrames.push(frames[selectedIndex]);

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
        const radarUrl = `${key}/256/{z}/{x}/{y}/2/1_1.png`;
        const layer = L.tileLayer(radarUrl, {
          opacity: 0,
          minZoom: MIN_MAP_ZOOM,
          maxNativeZoom: 7,
          maxZoom: MAX_MAP_ZOOM,
          noWrap: true,
          zIndex: 400 + idx,
          keepBuffer: 6,
        }).addTo(map);
        keptEntries.push({ key, layer, opacity: 0 });
      }
    });

    radarEntriesRef.current = keptEntries;
  }, [frames, frameIndex, radarHost, interactive]);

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

  // Play once from current position to the final ("Now") frame without repeating
  useEffect(() => {
    if (!interactive || !isPlaying || frames.length <= 1) return;

    const timerId = window.setInterval(() => {
      setFrameIndex((prev) => {
        if (prev >= frames.length - 1) {
          setIsPlaying(false);
          return frames.length - 1;
        }
        const next = prev + 1;
        if (next >= frames.length - 1) {
          setIsPlaying(false);
        }
        return next;
      });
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
      if (!map) {
        animationFrameId = window.requestAnimationFrame(drawRegionalWindArrows);
        return;
      }

      const zoom = map.getZoom();
      if (zoom < MIN_ARROW_ZOOM) {
        animationFrameId = window.requestAnimationFrame(drawRegionalWindArrows);
        return;
      }

      const windGrid = windGridRef.current;
      const fallbackFlowDeg = getWindFlowDirection(fallbackWindRef.current?.deg);
      const fallbackSpeedKmh = fallbackWindRef.current?.speedKmh ?? 14;

      const pixelSpacing = Math.max(40, Math.min(115, Math.round(96 * 0.84 ** (zoom - 5))));
      const shaftLength = Math.max(10, Math.min(18, Math.round(pixelSpacing * 0.26)));
      const headLength = Math.max(4.5, Math.min(7.2, shaftLength * 0.4));
      const headAngle = Math.PI / 6;

      gentleClock += 0.012;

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
          const localWind = interpolateWindDirection(latLng.lat, latLng.lng, windGrid);
          const directionDeg = localWind?.directionDeg ?? fallbackFlowDeg;
          if (directionDeg === undefined) continue;
          const speedKmh = localWind?.speedKmh ?? fallbackSpeedKmh;

          const flowAngle = ((directionDeg - 90) * Math.PI) / 180;
          const cosA = Math.cos(flowAngle);
          const sinA = Math.sin(flowAngle);

          const glidePx =
            Math.sin(gentleClock + r * 0.55 + c * 0.45) * Math.min(4, 2.2 + (speedKmh / 45) * 1.8);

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

  const flowDirectionDeg = getWindFlowDirection(wind?.deg);
  const selectedFlowDirectionDeg = interactive ? selectedWind?.directionDeg : undefined;
  const displayedFlowDirectionDeg = selectedFlowDirectionDeg ?? flowDirectionDeg;
  const displayedFlowDirectionLabel = getCardinalDirection(displayedFlowDirectionDeg);
  const displayedWindFromLabel =
    selectedFlowDirectionDeg === undefined
      ? wind?.directionLabel
      : getCardinalDirection((selectedFlowDirectionDeg + 180) % 360);
  const displayedWindSpeed =
    selectedFlowDirectionDeg === undefined
      ? wind?.speedKmh
      : Math.round(selectedWind?.speedKmh ?? 0);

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
          title:
            "Precipitation radar only; transparent areas mean no precipitation echo, not no clouds",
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

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (prev) return false;
      if (frames.length > 1 && frameIndex >= frames.length - 1) {
        setFrameIndex(0);
      }
      return true;
    });
  }, [frames.length, frameIndex]);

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

        {displayedWindSpeed !== undefined && (
          <div
            title={
              selectedFlowDirectionDeg === undefined
                ? "Current city wind; map arrows follow the selected radar time"
                : "Wind at the selected radar time"
            }
            className="pointer-events-none absolute top-3 right-3 z-[1000] flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-slate-100 shadow-sm backdrop-blur-xs"
          >
            <Wind className="h-3.5 w-3.5 text-teal-300" />
            <span>{displayedWindSpeed} km/h</span>
            {displayedWindFromLabel && (
              <span className="text-slate-300">
                from {displayedWindFromLabel}
                {displayedFlowDirectionLabel ? ` toward ${displayedFlowDirectionLabel}` : ""}
              </span>
            )}
            {displayedFlowDirectionDeg !== undefined && (
              <span
                title={`Wind flows toward ${displayedFlowDirectionLabel}; it does not track cloud movement`}
                style={{ transform: `rotate(${displayedFlowDirectionDeg}deg)` }}
                className="inline-flex items-center justify-center transition-transform duration-200 ease-out"
              >
                <ArrowUp className="h-3.5 w-3.5 text-purple-300" />
              </span>
            )}
          </div>
        )}

        {interactive && clickedPoint && (
          <div
            style={{
              left: `${Math.min(
                Math.max(clickedPoint.x, 12),
                Math.max(12, (sizeRef.current.width || 400) - 276),
              )}px`,
              top: `${Math.min(
                Math.max(clickedPoint.y, 12),
                Math.max(12, (sizeRef.current.height || 300) - 165),
              )}px`,
            }}
            className="absolute z-[1001] w-64 rounded-xl border border-white/15 bg-slate-950/95 p-3 text-xs text-slate-100 shadow-xl backdrop-blur-md"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-white">{clickedPoint.cityName}</span>
              <button
                type="button"
                onClick={() => setClickedPoint(null)}
                aria-label="Close location info"
                className="rounded px-1.5 py-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>

            {clickedPoint.loading ? (
              <p className="text-slate-400">Loading weather for nearest city...</p>
            ) : (
              <div className="space-y-1 text-slate-200">
                {clickedPoint.error ? (
                  <p className="text-amber-300">Weather temporarily unavailable here.</p>
                ) : (
                  <>
                    <div>
                      <span className="text-slate-400">Temp: </span>
                      <span className="font-medium">
                        {clickedPoint.tempC !== undefined ? `${clickedPoint.tempC}°C` : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Wind: </span>
                      <span className="font-medium">
                        {clickedPoint.windKmh !== undefined ? `${clickedPoint.windKmh} km/h` : "—"}
                        {clickedPoint.windDir ? ` ${clickedPoint.windDir}` : ""}
                      </span>
                    </div>
                  </>
                )}
                {onSelectCity && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCity(
                        clickedPoint.resolvedCity ??
                          ({
                            id: `${clickedPoint.lat.toFixed(4)},${clickedPoint.lon.toFixed(4)}`,
                            name: clickedPoint.cityName,
                            country: "",
                            lat: clickedPoint.lat,
                            lon: clickedPoint.lon,
                          } as GeoCity),
                      );
                      setClickedPoint(null);
                    }}
                    className="mt-2 w-full rounded-lg bg-purple-600 px-2.5 py-1.5 text-left font-medium text-white transition-colors hover:bg-purple-500"
                  >
                    Would you like to go to the weather dashboard for {clickedPoint.cityName}?
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-3 bottom-2.5 z-[1000] flex items-center justify-center sm:bottom-3">
          <div className="flex w-full max-w-64 items-center gap-2 rounded-full border border-white/10 bg-slate-950/80 px-2.5 py-1 text-[10px] font-medium text-slate-200 backdrop-blur-xs sm:max-w-80 sm:gap-2.5 sm:px-3 sm:py-1.5 sm:text-[11px] md:max-w-96 lg:max-w-64">
            <span className="shrink-0 text-slate-300">Light precip</span>
            <div
              className="h-1.5 flex-1 rounded-full sm:h-2"
              style={{
                background:
                  "linear-gradient(90deg, #3b82f6 0%, #06b6d4 35%, #eab308 65%, #f97316 82%, #ef4444 100%)",
              }}
            />
            <span className="shrink-0 text-slate-300">Heavy precip</span>
          </div>
        </div>
      </div>

      {interactive && (
        <div className="border-base-300 bg-base-300/60 flex h-12 shrink-0 items-center gap-2.5 border-t px-3.5 text-xs text-white sm:gap-3 sm:px-5">
          <button
            type="button"
            onClick={handleTogglePlay}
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
