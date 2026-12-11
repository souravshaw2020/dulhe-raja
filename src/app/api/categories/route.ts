import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ACTIVE_CATEGORIES } from "@/lib/categories";
import { sortSizes } from "@/lib/sizes";

function dedupeCaseInsensitive(values: string[]): string[] {
  const seen = new Map<string, string>();
  for (const raw of values) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}

// GET /api/categories
export async function GET() {
  try {
    const [fabricTypes, variants, priceBounds] = await Promise.all([
      prisma.product.findMany({
        select: { fabricType: true },
        distinct: ["fabricType"],
      }),
      prisma.productVariant.findMany({
        select: { size: true, color: true },
        distinct: ["size", "color"],
      }),
      prisma.product.aggregate({
        _min: { basePrice: true },
        _max: { basePrice: true },
      }),
    ]);

    const sizes = sortSizes(variants.map((v) => v.size));
    const colors = dedupeCaseInsensitive(variants.map((v) => v.color));
    const fabrics = dedupeCaseInsensitive(fabricTypes.map((f) => f.fabricType));

    return NextResponse.json({
      categories: [...ACTIVE_CATEGORIES],
      fabrics,
      sizes,
      colors,
      priceRange: {
        min: priceBounds._min.basePrice
          ? Number(priceBounds._min.basePrice)
          : 0,
        max: priceBounds._max.basePrice
          ? Number(priceBounds._max.basePrice)
          : 0,
      },
    });
  } catch (error) {
    console.error("Error fetching filter metadata:", error);
    return NextResponse.json(
      { error: "Failed to fetch categories and filters" },
      { status: 500 },
    );
  }
}
