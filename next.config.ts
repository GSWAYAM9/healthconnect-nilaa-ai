import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Razorpay Checkout opens in a frame and may use the payment request API.
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(), payment=(self \"https://api.razorpay.com\")" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Verification documents are uploaded through a server action (Vercel accepts request bodies up to 4.5 MB).
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  // Once CANONICAL_URL is set (e.g. https://healthconnect.nilaaai.com), the project's production *.vercel.app address forwards there.
  async redirects() {
    const canonical = process.env.CANONICAL_URL?.replace(/\/$/, "");
    const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    if (!canonical || !vercelHost) return [];
    return [{ source: "/:path*", has: [{ type: "host", value: vercelHost }], destination: `${canonical}/:path*`, permanent: false }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
