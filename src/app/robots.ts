import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "https://www.royaldulheraja.com";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/products"],
        disallow: ["/admin", "/api-docs", "/api/", "/cart", "/checkout", "/track-order"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}