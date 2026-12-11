import type { NextConfig } from "next";

const common = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const config: NextConfig = {
  poweredByHeader: false,
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  // WebSocket debug traffic is optional when using an authenticated HTTP preview.
  experimental: { reactDebugChannel: false, serverActions: {bodySizeLimit:"4mb"} },
  allowedDevOrigins: process.env.MYM_PREVIEW_HOST ? [process.env.MYM_PREVIEW_HOST] : [],
  serverExternalPackages: ["@electric-sql/pglite", "@electric-sql/pglite-pgvector", "pdf-parse", "@napi-rs/canvas"],
  async headers() {
    return [
      { source: "/:path*", headers: common },
      { source: "/admin/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
      { source: "/en/admin/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
      { source: "/:kind(proposal|contract)/:token", headers: [{ key: "X-Frame-Options", value: "DENY" }, { key: "Cache-Control", value: "private, no-store" }] },
      { source: "/en/:kind(proposal|contract)/:token", headers: [{ key: "X-Frame-Options", value: "DENY" }, { key: "Cache-Control", value: "private, no-store" }] },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/en/api/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/auth/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/en/auth/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
    ];
  },
};

export default config;
