import type { Metadata, Viewport } from "next";
import { Anton, JetBrains_Mono, Public_Sans } from "next/font/google";

import "./globals.css";

const anton = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-anton",
  display: "swap",
});

const publicSans = Public_Sans({
  weight: ["400", "600", "800"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-public-sans",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Verlan.ai — Traducteur d'argot, verlan et français-darija par IA",
  description:
    "Comprends le verlan, l'argot français, les abréviations, l'Arabizi et le français-darija grâce à l'IA.",
};

export const viewport: Viewport = {
  themeColor: "#F7F4EF",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="fr"
      data-scroll-behavior="smooth"
      className={`${anton.variable} ${publicSans.variable} ${jetBrainsMono.variable}`}
    >
      <body className="bg-paper font-body text-ink antialiased">{children}</body>
    </html>
  );
}
