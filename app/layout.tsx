import type { Metadata } from "next";
import "./globals.css";
import { PwaRegister } from "@/src/components/PwaRegister";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "Saheedah Mustapha’s CPC Academy",
    template: "%s · Saheedah Mustapha’s CPC Academy",
  },
  description:
    "A complete, local-first 30-day academy for beginner CPC exam preparation, codebook navigation, practice, remediation, and readiness.",
  applicationName: "Saheedah Mustapha’s CPC Academy",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Saheedah Mustapha’s CPC Academy",
  },
  openGraph: {
    type: "website",
    title: "Saheedah Mustapha’s CPC Academy",
    description: "A complete, local-first 30-day CPC exam-preparation academy.",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "CPC Academy — 30 days. One confident system.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Saheedah Mustapha’s CPC Academy",
    description: "A complete, local-first 30-day CPC exam-preparation academy.",
    images: ["/og.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
