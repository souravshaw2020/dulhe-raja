"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { formatINR } from "@/lib/session";
import { formatCategory } from "@/lib/categories";
// import { getCartSessionId } from "@/lib/session";
import styles from "./page.module.css";
import Loader from "@/components/Loader";
import { getWishlist, toggleWishlist, WISHLIST_EVENT } from "@/lib/wishlist";
import { useToast } from "@/components/ToastProvider";

interface ProductItem {
  id: string;
  name: string;
  category: string;
  fabricType: string;
  basePrice: number;
  discountPercent?: number | null;
  images: { s3Url: string; altText: string | null }[];
  variants: { id: string; size: string; color: string; stock: number }[];
}

interface FilterMeta {
  categories: string[];
  fabrics: string[];
  sizes: string[];
  colors: string[];
}

const DISCOUNT_OPTIONS: { label: string; value: string }[] = [
  { label: "All", value: "" },
  { label: "On Sale", value: "any" },
  { label: "10%+", value: "10" },
  { label: "20%+", value: "20" },
  { label: "30%+", value: "30" },
  { label: "50%+", value: "50" },
];

export default function ProductsClient() {
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category") || "";
  const initialDiscount =
    searchParams.get("minDiscount") ||
    (searchParams.get("discounted") === "true" ? "any" : "");
  const initialSizes = (searchParams.get("size") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const [category, setCategory] = useState(initialCategory);
  const [fabric, setFabric] = useState(searchParams.get("fabric") || "");
  const [query, setQuery] = useState("");
  const [selectedSizes, setSelectedSizes] = useState<string[]>(initialSizes);
  const [color, setColor] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [discountFilter, setDiscountFilter] = useState(initialDiscount);
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [meta, setMeta] = useState<FilterMeta>({
    categories: ["SHERWANI", "KURTA", "INDO_WESTERN"],
    fabrics: [],
    sizes: [],
    colors: [],
  });
  const [loading, setLoading] = useState(true);
  const [wishlistedIds, setWishlistedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const sync = () => {
      setWishlistedIds(new Set(getWishlist().map((item) => item.id)));
    };
    sync();
    window.addEventListener(WISHLIST_EVENT, sync);
    return () => window.removeEventListener(WISHLIST_EVENT, sync);
  }, []);

  const handleToggleWishlist = (product: ProductItem) => {
    const { added, items } = toggleWishlist({
      id: product.id,
      name: product.name,
      category: product.category,
      fabricType: product.fabricType,
      basePrice: Number(product.basePrice),
      discountPercent: product.discountPercent ?? null,
      imageUrl: product.images[0]?.s3Url || "/globe.svg",
    });
    setWishlistedIds(new Set(items.map((item) => item.id)));
    if (added) toast.success(`Saved ${product.name} to your wishlist.`);
    else toast.info(`Removed ${product.name} from your wishlist.`);
  };
  // const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    setCategory(searchParams.get("category") || "");
    setFabric(searchParams.get("fabric") || "");
    const urlDisc =
      searchParams.get("minDiscount") ||
      (searchParams.get("discounted") === "true" ? "any" : "");
    setDiscountFilter(urlDisc);
    const urlSizes = (searchParams.get("size") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    setSelectedSizes(urlSizes);
    setPage(1);
  }, [searchParams]);

  useEffect(() => {
    fetch("/api/categories")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: FilterMeta | null) => {
        if (data) setMeta(data);
      })
      .catch(() => undefined);
  }, []);

  const selectedSizesKey = selectedSizes.join(",");

  useEffect(() => {
    const controller = new AbortController();
    const loadProducts = async () => {
      setLoading(true);
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (category) params.set("category", category);
      if (fabric) params.set("fabric", fabric);
      if (selectedSizesKey) params.set("size", selectedSizesKey);
      if (color) params.set("color", color);
      if (minPrice) params.set("minPrice", minPrice);
      if (maxPrice) params.set("maxPrice", maxPrice);
      if (discountFilter === "any") {
        params.set("discounted", "true");
      } else if (discountFilter) {
        params.set("minDiscount", discountFilter);
      }
      if (inStock) params.set("inStock", "true");
      if (sort) params.set("sort", sort);
      params.set("page", String(page));
      params.set("limit", "9");

      try {
        const res = await fetch(`/api/products?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          data: ProductItem[];
          pagination: { totalPages: number };
        };
        setProducts(json.data || []);
        setTotalPages(Math.max(1, json.pagination?.totalPages || 1));
      } catch {
        // ignore abort
      } finally {
        setLoading(false);
      }
    };

    loadProducts();
    return () => controller.abort();
  }, [
    query,
    category,
    fabric,
    selectedSizesKey,
    color,
    minPrice,
    maxPrice,
    discountFilter,
    inStock,
    sort,
    page,
  ]);

  const toggleSizeFilter = (sz: string) => {
    setSelectedSizes((prev) =>
      prev.includes(sz) ? prev.filter((item) => item !== sz) : [...prev, sz],
    );
    setPage(1);
  };

  const resetFilters = () => {
    setCategory("");
    setFabric("");
    setQuery("");
    setSelectedSizes([]);
    setColor("");
    setMinPrice("");
    setMaxPrice("");
    setDiscountFilter("");
    setInStock(false);
    setSort("newest");
    setPage(1);
  };

  return (
    <main className={styles.wrapper}>
      <div className={styles.header}>
        <div>
          <div className={styles.eyebrow}>Dulhe Raja Catalog</div>
          <h1 className={styles.title}>
            {category ? formatCategory(category) : "All Occasion Wear"}
          </h1>
        </div>

        <div className={styles.controls}>
          <input
            type="search"
            placeholder="Search sherwanis, kurtas..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            className={styles.searchInput}
          />
          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className={styles.select}
          >
            <option value="newest">Newest First</option>
            <option value="discount_desc">Biggest Discount</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>
      </div>

      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <div className={styles.filterGroup}>
            <h3>Category</h3>
            <div className={styles.pillList}>
              <button
                type="button"
                className={`${styles.pill} ${category === "" ? styles.pillActive : ""}`}
                onClick={() => {
                  setCategory("");
                  setPage(1);
                }}
              >
                All
              </button>
              {meta.categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`${styles.pill} ${category === cat ? styles.pillActive : ""}`}
                  onClick={() => {
                    setCategory(cat);
                    setPage(1);
                  }}
                >
                  {formatCategory(cat)}
                </button>
              ))}
            </div>
          </div>

          {meta.fabrics.length > 0 && (
            <div className={styles.filterGroup}>
              <h3>Fabric</h3>
              <div className={styles.pillList}>
                {meta.fabrics.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`${styles.pill} ${fabric === f ? styles.pillActive : ""}`}
                    onClick={() => {
                      setFabric(fabric === f ? "" : f);
                      setPage(1);
                    }}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className={styles.filterGroup}>
            <h3>Discount</h3>
            <div className={styles.pillList}>
              {DISCOUNT_OPTIONS.map((opt) => (
                <button
                  key={opt.value || "all"}
                  type="button"
                  className={`${styles.pill} ${
                    discountFilter === opt.value ? styles.pillActive : ""
                  }`}
                  onClick={() => {
                    setDiscountFilter(opt.value);
                    setPage(1);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {meta.sizes.length > 0 && (
            <div className={styles.filterGroup}>
              <h3>
                Size
                {selectedSizes.length > 0 ? ` (${selectedSizes.length})` : ""}
              </h3>
              <div className={styles.pillList}>
                {meta.sizes.map((s) => {
                  const active = selectedSizes.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={active}
                      className={`${styles.pill} ${active ? styles.pillActive : ""}`}
                      onClick={() => toggleSizeFilter(s)}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {meta.colors.length > 0 && (
            <div className={styles.filterGroup}>
              <h3>Color</h3>
              <div className={styles.pillList}>
                {meta.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    title={c}
                    className={`${styles.pill} ${styles.colorPill} ${color === c ? styles.pillActive : ""}`}
                    onClick={() => {
                      setColor(color === c ? "" : c);
                      setPage(1);
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className={styles.filterGroup}>
            <h3>Price Range (INR)</h3>
            <div className={styles.priceInputs}>
              <input
                type="number"
                placeholder="Min"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
              />
              <input
                type="number"
                placeholder="Max"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => {
                setInStock(e.target.checked);
                setPage(1);
              }}
            />
            In stock only
          </label>

          <button
            type="button"
            onClick={resetFilters}
            className={styles.resetBtn}
          >
            Reset Filters
          </button>
        </aside>

        <div>
          {loading ? (
            <>
              <Loader variant="section" />
              <p style={{ color: "#7b665b", justifySelf: "center" }}>
                Loading styles...
              </p>
            </>
          ) : products.length === 0 ? (
            <p style={{ color: "#7b665b" }}>
              No matching styles found. Try clearing some filters.
            </p>
          ) : (
            <div className={styles.grid}>
              {products.map((product, index) => {
                const disc = product.discountPercent ?? 0;
                const finalPrice =
                  disc > 0
                    ? Number(product.basePrice) * (1 - disc / 100)
                    : Number(product.basePrice);

                const saved = wishlistedIds.has(product.id);
                return (
                  <article key={product.id} className={styles.card}>
                    <div className={styles.imageWrap}>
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
                          src={product.images[0]?.s3Url || "/globe.svg"}
                          alt={product.images[0]?.altText || product.name}
                          fill
                          loading={index < 3 ? "eager" : "lazy"}
                          sizes="(max-width: 900px) 50vw, 25vw"
                          className={styles.img}
                        />
                      </Link>
                    </div>
                    <Link
                      href={`/products/${product.id}`}
                      className={styles.info}
                    >
                      <h3>{product.name}</h3>
                      <div className={styles.meta}>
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
                        <span className={styles.fabric}>
                          {product.fabricType}
                        </span>
                      </div>
                    </Link>
                  </article>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <div className={styles.pagination}>
              <button
                type="button"
                className={styles.pageBtn}
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                className={styles.pageBtn}
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
