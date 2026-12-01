import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { ToastProvider } from "@/components/ToastProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Royal Dulhe Raja | Shree Shyam Creation – Groomwear & Ethnic Couture",
  description:
    "Bespoke sherwanis, kurtas, pyjamas, and Indo-Western groomwear from Royal Dulhe Raja (Shree Shyam Creation), Men's Ethnic Wear.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body
        suppressHydrationWarning
        style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}
      >
        <ToastProvider>
          <Navbar />
          <div style={{ flex: 1 }}>{children}</div>
          <Footer />
        </ToastProvider>
      </body>
    </html>
  );
}
