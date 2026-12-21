"use client";

import { AnimatePresence, motion } from "framer-motion";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { GeoCity } from "@/app/api/cities/route";

interface SearchBarProps {
  onSelectCity: (city: GeoCity) => void;
}

function getCityLabel(city: GeoCity) {
  return [city.name, city.state, city.country].filter(Boolean).join(", ");
}

function deduplicateCities(cities: GeoCity[]): GeoCity[] {
  const seen = new Set<string>();
  const unique: GeoCity[] = [];

  for (const city of cities) {
    const key = getCityLabel(city).toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(city);
    }
  }

  return unique;
}

export default function SearchBar({ onSelectCity }: SearchBarProps) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<GeoCity[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const skipNextSearchRef = useRef(false);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsOpen(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/cities?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data: { cities: GeoCity[] } = await res.json();
        setSuggestions(deduplicateCities(data.cities));
        setIsOpen(true);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setSuggestions([]);
        }
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function selectCity(city: GeoCity) {
    skipNextSearchRef.current = true;
    setQuery("");
    setIsOpen(false);
    onSelectCity(city);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    if (suggestions.length > 0) {
      selectCity(suggestions[0]);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/cities?q=${encodeURIComponent(trimmed)}`);
      if (!res.ok) return;
      const data: { cities: GeoCity[] } = await res.json();
      const unique = deduplicateCities(data.cities);
      if (unique.length > 0) {
        setSuggestions(unique);
        selectCity(unique[0]);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-full min-w-0 flex-1 sm:max-w-72 md:max-w-88 lg:max-w-md xl:max-w-136 2xl:max-w-176"
    >
      <form onSubmit={handleSubmit} className="w-full min-w-0">
        <label className="input input-sm sm:input-md 2xl:input-lg w-full max-w-full min-w-0 rounded-2xl text-sm sm:text-base lg:text-lg 2xl:text-xl">
          <motion.button
            type="submit"
            whileTap={{ scale: 0.94 }}
            transition={{ duration: 0.12 }}
            aria-label="Submit city search"
            className="shrink-0"
          >
            <svg
              aria-hidden="true"
              className="mx-1 h-[1.3em] opacity-50"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
            >
              <g
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeWidth="2.5"
                fill="none"
                stroke="currentColor"
              >
                <circle cx="11" cy="11" r="8"></circle>
                <path d="m21 21-4.3-4.3"></path>
              </g>
            </svg>
          </motion.button>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => suggestions.length > 0 && setIsOpen(true)}
            aria-label="Search for a city"
            placeholder="Search for a city..."
            className="w-full min-w-0 flex-1 text-base lg:text-lg 2xl:text-xl"
          />
        </label>
      </form>

      <AnimatePresence>
        {loading && (
          <motion.p
            key="searching-status"
            initial={{ opacity: 0, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -2 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute top-full left-1 z-20 mt-1 text-xs text-neutral-400 sm:text-sm"
          >
            Searching cities...
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && suggestions.length > 0 && (
          <motion.ul
            key="suggestions-dropdown"
            initial={{ opacity: 0, y: -4, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.99 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="bg-base-200 border-base-300 absolute top-full left-0 z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border p-1 text-sm shadow-lg sm:text-base"
          >
            {suggestions.map((city) => {
              const label = getCityLabel(city);

              return (
                <li key={label}>
                  <button
                    type="button"
                    onClick={() => selectCity(city)}
                    className="hover:bg-base-300/60 w-full truncate px-3 py-2 text-left transition-colors"
                  >
                    {label}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
