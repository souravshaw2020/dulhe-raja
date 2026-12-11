export interface WishlistItem {
  id: string;
  name: string;
  category: string;
  fabricType?: string;
  selectedSize?: string;
  selectedColor?: string;
  basePrice: number;
  discountPercent?: number | null;
  imageUrl: string;
  addedAt: string;
}

const STORAGE_KEY = "dulhe_raja_wishlist";
export const WISHLIST_EVENT = "wishlist-updated";

export function getWishlist(): WishlistItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as WishlistItem[]) : [];
  } catch {
    return [];
  }
}

function saveWishlist(items: WishlistItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(WISHLIST_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function isWishlisted(productId: string): boolean {
  return getWishlist().some((item) => item.id === productId);
}

export function toggleWishlist(item: Omit<WishlistItem, "addedAt">): {
  added: boolean;
  items: WishlistItem[];
} {
  const current = getWishlist();
  const exists = current.some((x) => x.id === item.id);
  const next = exists
    ? current.filter((x) => x.id !== item.id)
    : [{ ...item, addedAt: new Date().toISOString() }, ...current];
  saveWishlist(next);
  return { added: !exists, items: next };
}

export function removeFromWishlist(productId: string): WishlistItem[] {
  const next = getWishlist().filter((x) => x.id !== productId);
  saveWishlist(next);
  return next;
}

export function clearWishlist(): void {
  saveWishlist([]);
}
