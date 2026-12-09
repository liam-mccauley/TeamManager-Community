import type { NextConfig } from "next";

const securityHeaders = [
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value: "default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://lh3.googleusercontent.com https://*.googleusercontent.com; connect-src 'self' https://accounts.google.com https://*.googleapis.com; frame-ancestors 'none';",
  },
];

function getAllowedOrigins(): string[] {
  const origins = new Set<string>();

  if (process.env.AUTH_URL) {
    try {
      origins.add(new URL(process.env.AUTH_URL).host);
    } catch {
      // Ignore malformed AUTH_URL during build-time config evaluation
    }
  }

  if (process.env.ALLOWED_ORIGINS) {
    for (const raw of process.env.ALLOWED_ORIGINS.split(",")) {
      const entry = raw.trim();
      if (!entry) continue;
      if (entry.includes("://")) {
        try {
          origins.add(new URL(entry).host);
        } catch {
          // Skip invalid URL entries
        }
      } else {
        origins.add(entry);
      }
    }
  }

  return origins.size > 0 ? Array.from(origins) : ["localhost:3000"];
}

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    serverActions: {
      allowedOrigins: getAllowedOrigins(),
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;

