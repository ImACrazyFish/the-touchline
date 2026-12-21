import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Inter, Newsreader } from "next/font/google";
import { AppShell } from "@/components/layout/app-shell";
import { GraphicsProvider } from "@/components/providers/graphics";
import { ToastProvider } from "@/components/providers/toast";
import { TouchlineProvider } from "@/components/providers/touchline";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: { default: "THE TOUCHLINE", template: "%s · THE TOUCHLINE" },
  description: "Football journalism for your Football Manager save.",
};

export const viewport: Viewport = { themeColor: "#0d0e0e" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable} h-full`}>
      <body className="min-h-full">
        {/* The whole app reads per-user data in the browser, so it streams in after the static frame. */}
        <Suspense fallback={<div className="min-h-dvh bg-ink" />}>
          <ToastProvider>
            <TouchlineProvider>
              <GraphicsProvider>
                <AppShell>{children}</AppShell>
              </GraphicsProvider>
            </TouchlineProvider>
          </ToastProvider>
        </Suspense>
      </body>
    </html>
  );
}
