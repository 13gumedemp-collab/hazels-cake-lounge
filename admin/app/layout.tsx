import type { Metadata, Viewport } from "next";
import { Fraunces, Jost } from "next/font/google";
import "./globals.css";
import ServiceWorker from "@/components/ServiceWorker";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });
const jost = Jost({ subsets: ["latin"], variable: "--font-jost", display: "swap" });

export const metadata: Metadata = {
  title: "Hazel's Command Centre",
  description: "Private command centre for Hazel's Cake Lounge.",
  // A shared link shows the logo, the same picture the customer site uses.
  metadataBase: new URL("https://admin.hazelscakelounge.co.za"),
  openGraph: {
    type: "website", siteName: "Hazel's Cake Lounge", title: "Hazel's Command Centre", description: "Private command centre for Hazel's Cake Lounge.",
    images: [{ url: "/hazels-share-logo.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "The Hazel's Cake Lounge logo: a cake on a stand inside a gold circle" }],
  },
  twitter: { card: "summary_large_image", title: "Hazel's Command Centre", images: ["/hazels-share-logo.jpg"] },
  // Private, so it stays out of search results. Link previews still work.
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Hazel's CC" },
  // The circular gold mark, the same one the customer site wears in its tab.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0a08" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Runs before the first paint, so a workspace set to black and gold never
// flashes ivory on the way there. Kept inline and tiny for that reason.
const THEME_SCRIPT = `try{if(localStorage.getItem('hcl.admin.theme')==='dark')document.documentElement.classList.add('theme-dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${jost.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
