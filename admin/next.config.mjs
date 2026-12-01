const previousStorageOrigin = "https://qgzpoyyijafblzfiyhoc.supabase.co";
function configuredSupabaseOrigin(value) {
  if (!value) return previousStorageOrigin;
  const url = new URL(value);
  if (["localhost", "127.0.0.1"].includes(url.hostname) && process.env.NODE_ENV !== "production") return url.origin;
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url.origin) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be the HTTPS Supabase project origin.");
  }
  return url.origin;
}
const currentSupabaseOrigin = configuredSupabaseOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
// Previously stored public image URLs may still reference the old project.
// Keep the old origin for display only during the storage migration.
const storageImageOrigins = [...new Set([currentSupabaseOrigin, previousStorageOrigin])].join(" ");

/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  {
    key: "Content-Security-Policy",
    value: `default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${storageImageOrigins}; connect-src 'self' ${currentSupabaseOrigin}; font-src 'self' data:; media-src 'self'; manifest-src 'self'; upgrade-insecure-requests`,
  },
];

const nextConfig = {
  reactStrictMode: true,
  // Never reuse client-side cached server data for dynamic pages, so the
  // dashboard always reflects the live database when navigating.
  experimental: {
    staleTimes: { dynamic: 0, static: 30 },
  },
  turbopack: {
    root: import.meta.dirname,
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }] },
    ];
  },
};
export default nextConfig;
