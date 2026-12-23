import type { MetadataRoute } from "next";

// Pocketbook is a private app: nothing in it is meant to be found by search.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
