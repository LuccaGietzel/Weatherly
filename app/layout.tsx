import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { HeaderSearch } from "./components/HeaderSearch";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Weatherly",
  description: "See what the weather is like all around the world!",
  openGraph: {
    title: "Weatherly",
    description: "See what the weather is like all around the world!",
    type: "website",
  },
};

function HeaderFallback() {
  return (
    <div className="bg-base-200 flex min-h-24 w-full items-center px-3 pt-3 pb-2 sm:min-h-16 sm:px-5 lg:px-6">
      <div className="skeleton h-10 w-full rounded-2xl" />
    </div>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="bg-base-200 flex min-h-screen flex-col overflow-x-clip font-sans antialiased">
        <header className="w-full">
          <Suspense fallback={<HeaderFallback />}>
            <HeaderSearch />
          </Suspense>
        </header>
        <main className="bg-base-200 flex flex-1 flex-col">{children}</main>
      </body>
    </html>
  );
}
