export const STANDARD_SIZES: readonly string[] = [
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "36",
  "38",
  "40",
  "42",
  "44",
  "46",
  "Free Size",
];

export const LETTER_SIZES: readonly string[] = ["S", "M", "L", "XL", "XXL"];
export const NUMERIC_SIZES: readonly string[] = [
  "36",
  "38",
  "40",
  "42",
  "44",
  "46",
];

export function normalizeSizeKey(size: string): string {
  return size.trim().toLowerCase();
}

export function sortSizes(sizes: string[]): string[] {
  const orderMap = new Map(
    STANDARD_SIZES.map((sz, idx) => [normalizeSizeKey(sz), idx]),
  );
  const seen = new Map<string, string>();
  for (const raw of sizes) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizeSizeKey(trimmed);
    if (!seen.has(key)) {
      const canonical = STANDARD_SIZES.find((s) => normalizeSizeKey(s) === key);
      seen.set(key, canonical ?? trimmed);
    }
  }

  return Array.from(seen.entries())
    .sort(([keyA, valA], [keyB, valB]) => {
      const idxA = orderMap.get(keyA);
      const idxB = orderMap.get(keyB);
      if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
      if (idxA !== undefined) return -1;
      if (idxB !== undefined) return 1;
      const numA = Number(valA);
      const numB = Number(valB);
      if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA - numB;
      return valA.localeCompare(valB, undefined, { sensitivity: "base" });
    })
    .map(([, val]) => val);
}

export function buildSkuForSize(
  baseSku: string,
  size: string,
  totalSelected: number,
): string {
  const cleanBase = baseSku.trim();
  if (totalSelected <= 1) return cleanBase;

  const sizeCode = size
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "");
  if (!sizeCode) return cleanBase;

  const upperBase = cleanBase.toUpperCase();
  if (upperBase.endsWith(`-${sizeCode}`)) return cleanBase;
  return `${cleanBase}-${sizeCode}`;
}

export function getAllDisplaySizes(variantSizes: string[]): string[] {
  const result: string[] = [...STANDARD_SIZES];
  const seen = new Set(STANDARD_SIZES.map(normalizeSizeKey));

  for (const raw of variantSizes) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizeSizeKey(trimmed);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }

  return result;
}
