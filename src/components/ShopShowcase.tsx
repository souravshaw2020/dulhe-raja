"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatINR } from "@/lib/session";
import { formatCategory } from "@/lib/categories";
import { getWishlist, toggleWishlist, WISHLIST_EVENT } from "@/lib/wishlist";
import { useToast } from "@/components/ToastProvider";
// import { getCartSessionId } from "@/lib/session";
import styles from "@/app/page.module.css";

export interface StorefrontProduct {
  id: string;
  name: string;
  category: string;
  basePrice: number;
  discountPercent?: number | null;
  imageUrl: string;
  altText: string;
  defaultVariantId?: string;
}

const FILTER_TABS = [
  { key: "ALL", label: "All styles" },
  { key: "SHERWANI", label: "Sherwani" },
  { key: "KURTA", label: "Kurta/Pyjama" },
  { key: "INDO_WESTERN", label: "Indo-Western" },
];

export default function ShopShowcase({
  initialProducts,
}: {
  initialProducts: StorefrontProduct[];
}) {
  const { toast } = useToast();
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [wishlistedIds, setWishlistedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const sync = () => {
      setWishlistedIds(new Set(getWishlist().map((item) => item.id)));
    };
    sync();
    window.addEventListener(WISHLIST_EVENT, sync);
    return () => window.removeEventListener(WISHLIST_EVENT, sync);
  }, []);

  const handleToggleWishlist = (product: StorefrontProduct) => {
    const { added, items } = toggleWishlist({
      id: product.id,
      name: product.name,
      category: product.category,
      basePrice: product.basePrice,
      discountPercent: product.discountPercent ?? null,
      imageUrl: product.imageUrl,
    });
    setWishlistedIds(new Set(items.map((item) => item.id)));
    if (added) toast.success(`Saved ${product.name} to your wishlist.`);
    else toast.info(`Removed ${product.name} from your wishlist.`);
  };

  const filtered = initialProducts.filter((p) => {
    const matchesCat =
      activeCategory === "ALL" || p.category === activeCategory;
    const matchesDiscount = !discountedOnly || (p.discountPercent ?? 0) > 0;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    return matchesCat && matchesDiscount && matchesSearch;
  });

  return (
    <section
      className={`${styles.section} ${styles.productsSection}`}
      id="shop"
    >
      <div className={styles.sectionHead}>
        <div>
          <div className={styles.eyebrow}>The Royal Dulhe Raja edit</div>
          <h2>Shop customer favourites</h2>
        </div>
        <p className={styles.sectionIntro}>
          Explore the styles that bring tradition and a fresh point of view
          together.
        </p>
      </div>

      <div className={styles.filters}>
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveCategory(tab.key)}
            className={`${styles.filter} ${
              activeCategory === tab.key ? styles.filterActive : ""
            }`}
          >
            {tab.label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setDiscountedOnly((prev) => !prev)}
          className={`${styles.filter} ${
            discountedOnly ? styles.filterActive : ""
          }`}
        >
          On Sale
        </button>

        <input
          id="product-search"
          aria-label="Search products"
          placeholder="Search styles..."
          className={styles.searchInput}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <p style={{ padding: "24px 0", color: "#7b665b", fontSize: "13px" }}>
          No styles match that search. Try another name, category, or turn off
          the On Sale filter.
        </p>
      ) : (
        <div className={styles.products}>
          {filtered.map((product, index) => {
            const disc = product.discountPercent ?? 0;
            const finalPrice =
              disc > 0
                ? product.basePrice * (1 - disc / 100)
                : product.basePrice;
            const saved = wishlistedIds.has(product.id);

            return (
              <article key={product.id} className={styles.product}>
                <div className={styles.productImage}>
                  <span className={styles.tag}>
                    {disc > 0
                      ? `${disc}% OFF`
                      : formatCategory(product.category)}
                  </span>
                  <button
                    type="button"
                    aria-label={
                      saved ? "Remove from wishlist" : "Add to wishlist"
                    }
                    onClick={() => handleToggleWishlist(product)}
                    style={{
                      position: "absolute",
                      top: "10px",
                      right: "10px",
                      zIndex: 3,
                      width: "32px",
                      height: "32px",
                      borderRadius: "999px",
                      border: "1px solid #e7daca",
                      background: "rgba(255,255,255,0.92)",
                      color: saved ? "#6f1729" : "#5f4b40",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                    }}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill={saved ? "currentColor" : "none"}
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="M12 21s-7-4.35-9.33-8.5C.8 9.2 2.4 5.5 6.2 5.5c2.1 0 3.5 1.1 4.3 2.4.8-1.3 2.2-2.4 4.3-2.4 3.8 0 5.4 3.7 3.53 7C19 16.65 12 21 12 21Z" />
                    </svg>
                  </button>
                  <Link
                    href={`/products/${product.id}`}
                    style={{
                      position: "relative",
                      display: "block",
                      width: "100%",
                      height: "100%",
                    }}
                  >
                    <Image
                      src={product.imageUrl}
                      alt={product.altText}
                      fill
                      loading={index < 2 ? "eager" : "lazy"}
                      sizes="(max-width: 650px) 50vw, 25vw"
                      className={styles.productImgEl}
                    />
                  </Link>
                </div>
                <Link
                  href={`/products/${product.id}`}
                  className={styles.productInfo}
                  style={{ display: "block" }}
                >
                  <h3>{product.name}</h3>
                  <div className={styles.productMeta}>
                    <span className={styles.price}>
                      {formatINR(finalPrice)}
                      {disc > 0 && (
                        <span
                          style={{
                            marginLeft: "6px",
                            fontSize: "11px",
                            color: "#7b665b",
                            textDecoration: "line-through",
                            fontWeight: 400,
                          }}
                        >
                          {formatINR(product.basePrice)}
                        </span>
                      )}
                    </span>
                    <span className={styles.productType}>
                      {formatCategory(product.category)}
                    </span>
                  </div>
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
