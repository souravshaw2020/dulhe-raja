export const ACTIVE_CATEGORIES = [
  "SHERWANI",
  "KURTA",
  "INDO_WESTERN",
] as const;

export type ActiveCategory = (typeof ACTIVE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<string, string> = {
  SHERWANI: "Sherwani",
  KURTA: "Kurta/Pyjama",
  INDO_WESTERN: "Indo-Western",
};

export function formatCategory(category: string): string {
  return CATEGORY_LABELS[category] ?? category.replace(/_/g, " ");
}
