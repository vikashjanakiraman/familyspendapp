import type { Metadata, Viewport } from "next";
import { AppProvider } from "@/components/AppProvider";
import { AppShell } from "@/components/AppShell";
import { PwaManager } from "@/components/PwaManager";
import "./globals.css";

export const metadata: Metadata = {
  title: "FamilySpend — Shared Group Expense & Spending Analytics",
  description:
    "Simple, mobile-first group expense tracker for families, households, roommates, and trips.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FamilySpend",
  },
  icons: {
    icon: "/icon-192.png",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#15803d",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <PwaManager />
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
