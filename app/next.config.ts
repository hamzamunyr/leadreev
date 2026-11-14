import type { NextConfig } from "next";

// Security headers for the public marketing pages only. The dashboard and the pages customers
// publish are left alone (they are embedded and previewed in frames).
const marketingHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return ["/", "/pricing", "/login", "/signup", "/welcome"].map((source) => ({ source, headers: marketingHeaders }));
  },
};

export default nextConfig;
