import { type NextRequest, NextResponse } from "next/server";

export interface GeoCity {
  name: string;
  state?: string;
  country: string;
  lat: number;
  lon: number;
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";

  if (q.length < 2) {
    return NextResponse.json({ cities: [] satisfies GeoCity[] });
  }

  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Missing OPENWEATHER_API_KEY" }, { status: 500 });
  }

  const url = new URL("https://api.openweathermap.org/geo/1.0/direct");
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "5");
  url.searchParams.set("appid", apiKey);

  const res = await fetch(url.toString(), {
    signal: request.signal,
  });

  if (!res.ok) {
    return NextResponse.json({ error: "Failed to fetch matching cities" }, { status: res.status });
  }

  const raw: Array<{
    name: string;
    state?: string;
    country: string;
    lat: number;
    lon: number;
  }> = await res.json();

  const cities: GeoCity[] = raw.map((item) => ({
    name: item.name,
    state: item.state,
    country: item.country,
    lat: item.lat,
    lon: item.lon,
  }));

  return NextResponse.json({ cities });
}
