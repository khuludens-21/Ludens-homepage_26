import type { NextConfig } from "next";
import activities from "./website/content/activities.json";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Production uses GitHub storage; local drafts and env files are never assets.
  outputFileTracingExcludes: {
    "/*": [".ludens-admin/**/*", ".env*", ".git/**/*"],
  },
  async headers() {
    const adminHeaders = [
      { key: "X-Frame-Options", value: "DENY" },
      {
        key: "Content-Security-Policy",
        value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
      },
      { key: "Referrer-Policy", value: "same-origin" },
    ];
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Content-Type-Options", value: "nosniff" }],
      },
      {
        source: "/assets/:folder(admin|brand)/:file([a-zA-Z0-9_-]+)\\.ai",
        headers: [
          { key: "Content-Type", value: "application/octet-stream" },
          { key: "Content-Disposition", value: "attachment" },
        ],
      },
      { source: "/admin/:path*", headers: adminHeaders },
      { source: "/api/admin/:path*", headers: adminHeaders },
    ];
  },
  async rewrites() {
    if (process.env.NODE_ENV !== "production") return [];
    // A local checkout may contain generated previews in public/.
    // Resolve these requests before Next checks for static files.
    return {
      beforeFiles: [
        {
          source: "/__mobile-:preview([a-z]+)\\.html",
          destination: "/_not-found",
        },
        {
          source: "/__mobile-preview.css",
          destination: "/_not-found",
        },
      ],
    };
  },
  async redirects() {
    const activityRedirects = activities
      .filter((a) => a.sourceId && a.sourceId !== a.id)
      .map((a) => ({
        source: `/activity/${a.sourceId}`,
        destination: `/activity/${a.id}`,
        permanent: true,
      }));
    return [
      { source: "/favicon.ico", destination: "/assets/ludens-controller.ico", permanent: false },
      ...activityRedirects,
    ];
  },
};

export default nextConfig;
