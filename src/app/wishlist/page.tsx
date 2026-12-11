"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatINR } from "@/lib/session";
import { formatCategory } from "@/lib/categories";
import {
  clearWishlist,
  getWishlist,
  removeFromWishlist,
  WISHLIST_EVENT,
  type WishlistItem,
} from "@/lib/wishlist";
import { useToast } from "@/components/ToastProvider";
import styles from "./page.module.css";

export default function WishlistPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const sync = () => {
      setItems(getWishlist());
      setLoaded(true);
    };
    sync();
    window.addEventListener(WISHLIST_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(WISHLIST_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const handleRemove = (item: WishlistItem) => {
    setItems(removeFromWishlist(item.id));
    toast.info(`Removed ${item.name} from wishlist.`);
  };

  const handleClear = () => {
    clearWishlist();
    setItems([]);
    toast.info("Wishlist cleared.");
  };

  return (
    <main className={styles.wrapper}>
      <div className={styles.header}>
        <div>
          <div className={styles.eyebrow}>Saved Styles</div>
          <h1 className={styles.title}>
            Your Wishlist {loaded ? `(${items.length})` : ""}
          </h1>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            className={styles.btnOutline}
            onClick={handleClear}
          >
            Clear Wishlist
          </button>
        )}
      </div>

      {!loaded ? null : items.length === 0 ? (
        <div className={styles.empty}>
          <p>
            You haven&apos;t saved any styles yet. Tap the heart icon on any
            sherwani, kurta/pyjama, or Indo-Western piece to bookmark it here.
          </p>
          <Link href="/products" className={styles.btn}>
            Explore Collection
          </Link>
        </div>
      ) : (
        <div className={styles.grid}>
          {items.map((item) => {
            const disc = item.discountPercent ?? 0;
            const finalPrice =
              disc > 0 ? item.basePrice * (1 - disc / 100) : item.basePrice;

            return (
              <article key={item.id} className={styles.card}>
                <div className={styles.imageWrap}>
                  <span className={styles.tag}>
                    {disc > 0 ? `${disc}% OFF` : formatCategory(item.category)}
                  </span>
                  <Link
                    href={`/products/${item.id}`}
                    style={{
                      position: "relative",
                      display: "block",
                      width: "100%",
                      height: "100%",
                    }}
                  >
                    <Image
                      src={item.imageUrl || "/globe.svg"}
                      alt={item.name}
                      fill
                      sizes="(max-width: 650px) 50vw, 25vw"
                      className={styles.img}
                    />
                  </Link>
                </div>

                <div className={styles.info}>
                  <Link href={`/products/${item.id}`} className={styles.name}>
                    {item.name}
                  </Link>
                  {(item.selectedSize || item.selectedColor) && (
                    <div className={styles.variantMeta}>
                      {[
                        item.selectedSize ? `Size ${item.selectedSize}` : null,
                        item.selectedColor || null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  )}
                  <div className={styles.priceRow}>
                    <span>{formatINR(finalPrice)}</span>
                    {disc > 0 && (
                      <span className={styles.strike}>
                        {formatINR(item.basePrice)}
                      </span>
                    )}
                  </div>
                  <div className={styles.actions}>
                    <Link
                      href={`/products/${item.id}`}
                      className={styles.btn}
                      style={{ flex: 1 }}
                    >
                      View Style
                    </Link>
                    <button
                      type="button"
                      className={styles.btnRemove}
                      onClick={() => handleRemove(item)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
