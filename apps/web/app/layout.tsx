import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import "./globals.css";
import { Geist } from "next/font/google";
import { BASE_PATH } from "@/lib/site";
import { cn } from "@/lib/utils";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Ticket Alerts",
  description: "Get a phone alert the moment your shows open for booking.",
  manifest: BASE_PATH ? undefined : "/manifest.webmanifest",
  icons: { icon: `${BASE_PATH}/icon.svg`, apple: `${BASE_PATH}/icon-192.png` },
};

export const viewport: Viewport = {
  themeColor: "#5b3df5",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable)}>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
