import type { NextConfig } from "next";

const s3Bucket = process.env.AWS_S3_BUCKET_NAME || "royal-dulhe-raja-bucket";
const s3Region = process.env.AWS_REGION || "ap-south-1";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: `${s3Bucket}.s3.${s3Region}.amazonaws.com`,
        pathname: "/products/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source:
          "/api/(auth|export|import|subscribers|notifications|upload|docs)/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
      {
        source: "/admin/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
    ];
  },
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
