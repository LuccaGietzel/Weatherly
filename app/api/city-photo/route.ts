import { type NextRequest, NextResponse } from "next/server";

export interface CityPhoto {
  imageUrl: string;
  alt: string;
  photographerName: string;
  photographerUrl: string;
  photoUrl: string;
}

async function searchUnsplash(query: string, accessKey: string) {
  const url = new URL("https://api.unsplash.com/search/photos");
  url.searchParams.set("query", query);
  url.searchParams.set("per_page", "1");
  url.searchParams.set("orientation", "landscape");

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Client-ID ${accessKey}`,
    },
    next: { revalidate: 86400 },
  });

  if (!res.ok) {
    return null;
  }

  const data: {
    results?: Array<{
      alt_description?: string | null;
      description?: string | null;
      urls: { regular: string };
      links: { html: string };
      user: { name: string; links: { html: string } };
    }>;
  } = await res.json();

  return data.results?.[0] ?? null;
}

export async function GET(request: NextRequest) {
  const cityName = request.nextUrl.searchParams.get("city")?.trim() ?? "";
  const region = request.nextUrl.searchParams.get("region")?.trim() ?? "";

  if (!cityName) {
    return NextResponse.json({ photo: null satisfies CityPhoto | null });
  }

  const accessKey = process.env.UNSPLASH_ACCESS_KEY;
  if (!accessKey) {
    return NextResponse.json({ error: "Missing UNSPLASH_ACCESS_KEY" }, { status: 500 });
  }

  // Only search scoped queries when region is present; otherwise use cityName.
  // Never fall back from a scoped query to an unscoped cityName query.
  const queries = region
    ? [`${cityName} ${region}`, `${cityName} ${region} city`]
    : [`${cityName} city`, cityName];

  let item = null;
  for (const q of queries) {
    item = await searchUnsplash(q, accessKey);
    if (item) break;
  }

  if (!item) {
    return NextResponse.json({ photo: null satisfies CityPhoto | null });
  }

  const photo: CityPhoto = {
    imageUrl: item.urls.regular,
    alt: item.alt_description || item.description || `${cityName} cityscape`,
    photographerName: item.user.name,
    photographerUrl: item.user.links.html,
    photoUrl: item.links.html,
  };

  return NextResponse.json({ photo });
}
