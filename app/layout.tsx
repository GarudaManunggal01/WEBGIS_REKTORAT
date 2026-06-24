import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "WebGIS 3D – Gedung Rektorat UPN \"Veteran\" Yogyakarta",
  description:
    "Visualisasi WebGIS 3D Gedung Rektorat UPN \"Veteran\" Yogyakarta. Jelajahi model 3D bangunan secara interaktif dengan fitur zoom, rotate, dan informasi gedung.",
  keywords: ["WebGIS", "3D", "Rektorat", "UPN", "Veteran", "Yogyakarta", "GIS"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={inter.className}>
      <body>{children}</body>
    </html>
  );
}
