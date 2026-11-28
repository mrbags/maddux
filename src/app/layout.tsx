import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://maddux.phineas.cloud";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Maddux | Proposals with pinpoint control",
    template: "%s | Maddux",
  },
  description:
    "Maddux turns messy discovery-call notes into a polished, client-ready proposal in under a minute, then scores it and predicts the client's objections.",
  openGraph: {
    title: "Maddux | Proposals with pinpoint control",
    description: "Turn messy client notes into winning proposals.",
    siteName: "Maddux",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#2563eb",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-white font-sans text-slate-900">{children}</body>
    </html>
  );
}
