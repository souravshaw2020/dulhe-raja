"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatINR } from "@/lib/session";
import { formatCategory } from "@/lib/categories";
import { isWishlisted, toggleWishlist, WISHLIST_EVENT } from "@/lib/wishlist";
import { getAllDisplaySizes, normalizeSizeKey } from "@/lib/sizes";
// import { getCartSessionId } from "@/lib/session";
import styles from "./page.module.css";
import { useToast } from "@/components/ToastProvider";

interface VariantData {
  id: string;
  color: string;
  size: string;
  sku: string;
  stock: number;
  priceAdjustment: number;
}

interface ImageData {
  id: string;
  s3Url: string;
  altText: string | null;
  isPrimary: boolean;
}

export interface ProductDetailData {
  id: string;
  name: string;
  description: string | null;
  category: string;
  fabricType: string;
  basePrice: number;
  discountPercent?: number | null;
  allowsCustomTailoring: boolean;
  images: ImageData[];
  variants: VariantData[];
}

export default function ProductDetailClient({
  product,
}: {
  product: ProductDetailData;
}) {
  const { toast } = useToast();
  const [activeImage, setActiveImage] = useState(
    product.images[0]?.s3Url || "/globe.svg",
  );

  const uniqueColors = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const v of product.variants) {
      const c = v.color.trim();
      if (c && !seen.has(c)) {
        seen.add(c);
        list.push(c);
      }
    }
    return list;
  }, [product.variants]);

  const firstAvailableVariant = useMemo(
    () => product.variants.find((v) => v.stock > 0) ?? null,
    [product.variants],
  );

  const [selectedColor, setSelectedColor] = useState<string>(
    firstAvailableVariant?.color.trim() || uniqueColors[0] || "",
  );
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    firstAvailableVariant?.id || "",
  );
  // const [quantity, setQuantity] = useState(1);
  // const [bagMsg, setBagMsg] = useState<string | null>(null);
  const [savedInWishlist, setSavedInWishlist] = useState(false);

  const [showTailoring, setShowTailoring] = useState(false);
  const [tailorStatus, setTailorStatus] = useState<string | null>(null);
  const [tailorForm, setTailorForm] = useState({
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    // UPPER (Royal Dulhe Raja slip: L, C, B, H | S, A, N, CB)
    kurtaLength: "",
    chest: "",
    belly: "",
    upperHip: "",
    shoulderWidth: "",
    armLength: "",
    neck: "",
    crossBack: "",
    // LOWER (Royal Dulhe Raja slip: L, W, AF, HF | H, TH, KN, B)
    pyjamaLength: "",
    waist: "",
    af: "",
    hf: "",
    hip: "",
    thigh: "",
    knee: "",
    bottom: "",
    // Turban & Foot
    turbanSize: "",
    footSize: "",
    fittingType: "REGULAR",
    notes: "",
  });

  useEffect(() => {
    const sync = () => setSavedInWishlist(isWishlisted(product.id));
    sync();
    window.addEventListener(WISHLIST_EVENT, sync);
    return () => window.removeEventListener(WISHLIST_EVENT, sync);
  }, [product.id]);

  const allDisplaySizes = useMemo(
    () => getAllDisplaySizes(product.variants.map((v) => v.size)),
    [product.variants],
  );

  const variantsForColor = useMemo(() => {
    if (!selectedColor) return product.variants;
    return product.variants.filter((v) => v.color.trim() === selectedColor);
  }, [product.variants, selectedColor]);

  const variantBySizeKey = useMemo(() => {
    const map = new Map<string, VariantData>();
    for (const v of variantsForColor) {
      const key = normalizeSizeKey(v.size);
      const existing = map.get(key);
      if (!existing || (existing.stock <= 0 && v.stock > 0)) {
        map.set(key, v);
      }
    }
    return map;
  }, [variantsForColor]);

  const selectedVariant = product.variants.find(
    (v) => v.id === selectedVariantId,
  );
  // const maxStock = selectedVariant?.stock ?? 0;

  const handleSelectColor = (color: string) => {
    setSelectedColor(color);
    const colorVariants = product.variants.filter(
      (v) => v.color.trim() === color,
    );
    const currentSizeKey = selectedVariant
      ? normalizeSizeKey(selectedVariant.size)
      : "";
    const sameSizeInStock = currentSizeKey
      ? colorVariants.find(
          (v) => normalizeSizeKey(v.size) === currentSizeKey && v.stock > 0,
        )
      : undefined;
    const nextVariant =
      sameSizeInStock || colorVariants.find((v) => v.stock > 0) || null;
    setSelectedVariantId(nextVariant?.id || "");
    // if (nextVariant && nextVariant.stock > 0) {
    //   setQuantity((q) => Math.min(Math.max(1, q), nextVariant.stock));
    // } else {
    //   setQuantity(1);
    // }
  };

  const handleSelectSize = (variant: VariantData) => {
    if (variant.stock <= 0) return;
    setSelectedVariantId(variant.id);
    // setQuantity((q) => Math.min(Math.max(1, q), variant.stock));
  };

  const rawPrice = product.basePrice + (selectedVariant?.priceAdjustment || 0);
  const disc = product.discountPercent ?? 0;
  const finalPrice = disc > 0 ? rawPrice * (1 - disc / 100) : rawPrice;
  // const outOfStock = selectedVariant ? selectedVariant.stock <= 0 : true;

  // const handleAddToCart = async () => {
  //   setBagMsg(null);
  //   const sessionId = getCartSessionId();
  //   try {
  //     const res = await fetch("/api/cart", {
  //       method: "POST",
  //       headers: { "Content-Type": "application/json" },
  //       body: JSON.stringify({
  //         sessionId,
  //         productId: product.id,
  //         variantId: selectedVariant?.id,
  //         quantity,
  //       }),
  //     });
  //     if (!res.ok) {
  //       setBagMsg("Could not add to bag.");
  //       return;
  //     }
  //     window.dispatchEvent(new Event("cart-updated"));
  //     setBagMsg("Added to your bag.");
  //   } catch {
  //     setBagMsg("Network error.");
  //   }
  // };

  const handleToggleWishlist = () => {
    const { added } = toggleWishlist({
      id: product.id,
      name: product.name,
      category: product.category,
      fabricType: product.fabricType,
      selectedSize: selectedVariant?.size,
      selectedColor: selectedVariant?.color || selectedColor || undefined,
      basePrice: product.basePrice,
      discountPercent: product.discountPercent ?? null,
      imageUrl: product.images[0]?.s3Url || "/globe.svg",
    });
    setSavedInWishlist(added);
    if (added) toast.success(`Saved ${product.name} to your wishlist.`);
    else toast.info(`Removed ${product.name} from your wishlist.`);
  };

  const toOptNum = (val: string): number | undefined => {
    const t = val.trim();
    if (!t) return undefined;
    const n = Number(t);
    return Number.isNaN(n) ? undefined : n;
  };

  const handleSaveTailoring = async (e: FormEvent) => {
    e.preventDefault();
    setTailorStatus("Saving measurements...");
    try {
      const res = await fetch("/api/custom-tailoring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          customerName: tailorForm.customerName.trim(),
          customerPhone: tailorForm.customerPhone.trim(),
          customerEmail: tailorForm.customerEmail.trim() || undefined,
          // UPPER
          kurtaLength: toOptNum(tailorForm.kurtaLength),
          chest: Number(tailorForm.chest),
          belly: toOptNum(tailorForm.belly),
          upperHip: toOptNum(tailorForm.upperHip),
          shoulderWidth: Number(tailorForm.shoulderWidth),
          armLength: Number(tailorForm.armLength),
          neck: toOptNum(tailorForm.neck),
          crossBack: toOptNum(tailorForm.crossBack),
          // LOWER
          pyjamaLength: toOptNum(tailorForm.pyjamaLength),
          waist: Number(tailorForm.waist),
          af: toOptNum(tailorForm.af),
          hf: toOptNum(tailorForm.hf),
          hip: toOptNum(tailorForm.hip),
          thigh: toOptNum(tailorForm.thigh),
          knee: toOptNum(tailorForm.knee),
          bottom: toOptNum(tailorForm.bottom),
          // Turban & Foot
          turbanSize: toOptNum(tailorForm.turbanSize),
          footSize: tailorForm.footSize.trim() || undefined,
          fittingType: tailorForm.fittingType,
          notes: tailorForm.notes.trim() || undefined,
        }),
      });

      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        const errMsg = data.error || "Invalid measurement values.";
        setTailorStatus(errMsg);
        toast.error(errMsg);
        return;
      }

      try {
        const rawMap = localStorage.getItem("dulhe_raja_tailoring_map");
        const parsed = rawMap ? (JSON.parse(rawMap) as unknown) : {};
        const map =
          parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? (parsed as Record<string, string>)
            : {};
        map[product.id] = data.id;
        localStorage.setItem("dulhe_raja_tailoring_map", JSON.stringify(map));
      } catch {
        // ignore corrupted or unavailable localStorage
      }

      const okMsg =
        "Measurements saved and linked to this product for our tailors.";
      setTailorStatus(okMsg);
      toast.success(okMsg);
    } catch {
      const netMsg = "Network error saving measurements.";
      setTailorStatus(netMsg);
      toast.error(netMsg);
    }
  };

  return (
    <main className={styles.wrapper}>
      <div className={styles.breadcrumb}>
        <Link href="/">Home</Link> / <Link href="/products">Shop</Link> /{" "}
        <span>{product.name}</span>
      </div>

      <div className={styles.layout}>
        <div className={styles.gallery}>
          <div className={styles.mainImageWrap}>
            <Image
              key={activeImage}
              src={activeImage}
              alt={product.name}
              fill
              loading="eager"
              sizes="(max-width: 820px) 100vw, 50vw"
              className={styles.mainImg}
            />
          </div>
          {product.images.length > 1 && (
            <div className={styles.thumbs}>
              {product.images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImage(img.s3Url)}
                  className={`${styles.thumbBtn} ${
                    activeImage === img.s3Url ? styles.thumbActive : ""
                  }`}
                >
                  <Image
                    src={img.s3Url}
                    alt={img.altText || product.name}
                    fill
                    sizes="72px"
                    style={{ objectFit: "cover", objectPosition: "top center" }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.details}>
          <span className={styles.eyebrow}>
            {formatCategory(product.category)} · {product.fabricType}
          </span>
          <h1 className={styles.title}>{product.name}</h1>

          <div className={styles.priceRow}>
            <span className={styles.price}>
              {formatINR(finalPrice)}
              {disc > 0 && (
                <span
                  style={{
                    marginLeft: "8px",
                    fontSize: "14px",
                    color: "#7b665b",
                    textDecoration: "line-through",
                    fontWeight: 400,
                  }}
                >
                  {formatINR(rawPrice)}
                </span>
              )}
            </span>
            {disc > 0 && (
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#1f6f43",
                  letterSpacing: "0.06em",
                }}
              >
                {disc}% OFF
              </span>
            )}
            <span className={styles.stock}>
              {selectedVariant && selectedVariant.stock > 0
                ? `${selectedVariant.stock} in stock · SKU ${selectedVariant.sku}`
                : "Currently out of stock"}
            </span>
          </div>

          {product.description && (
            <p className={styles.desc}>{product.description}</p>
          )}

          {uniqueColors.length > 0 && (
            <div>
              <div className={styles.selectorHeader}>
                <span className={styles.label}>Color</span>
                <span className={styles.selectedValue}>{selectedColor}</span>
              </div>
              <div className={styles.variantGrid}>
                {uniqueColors.map((color) => {
                  const hasStockInColor = product.variants.some(
                    (v) => v.color.trim() === color && v.stock > 0,
                  );
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => handleSelectColor(color)}
                      className={`${styles.variantBtn} ${
                        selectedColor === color ? styles.variantActive : ""
                      } ${!hasStockInColor ? styles.colorMuted : ""}`}
                    >
                      {color}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <div className={styles.selectorHeader}>
              <span className={styles.label}>Select Size</span>
              <span className={styles.selectedValue}>
                {selectedVariant
                  ? `Selected: ${selectedVariant.size}`
                  : "No sizes available"}
              </span>
            </div>
            <div
              className={styles.sizeGrid}
              role="radiogroup"
              aria-label="Select Size"
            >
              {allDisplaySizes.map((sz) => {
                const match = variantBySizeKey.get(normalizeSizeKey(sz));
                const isAvailable = Boolean(match && match.stock > 0);
                const isSelected = Boolean(
                  isAvailable && match && selectedVariantId === match.id,
                );

                return (
                  <button
                    key={sz}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-disabled={!isAvailable}
                    disabled={!isAvailable}
                    title={
                      isAvailable
                        ? `Select size ${sz} (${match!.stock} in stock)`
                        : `Size ${sz} is not available`
                    }
                    onClick={() => {
                      if (isAvailable && match) handleSelectSize(match);
                    }}
                    className={`${styles.sizeBtn} ${
                      isSelected ? styles.sizeActive : ""
                    } ${!isAvailable ? styles.sizeUnavailable : ""}`}
                  >
                    <span>{sz}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.qtyRow}>
            {/* <input
              type="number"
              min={1}
              max={maxStock > 0 ? maxStock : 1}
              disabled={maxStock <= 0}
              value={quantity}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                if (Number.isNaN(parsed)) {
                  setQuantity(1);
                  return;
                }
                const upper = maxStock > 0 ? maxStock : 1;
                setQuantity(Math.min(upper, Math.max(1, parsed)));
              }}
              className={styles.qtyInput}
              aria-label="Quantity"
            /> */}
            <button
              type="button"
              onClick={handleToggleWishlist}
              style={{
                flex: 1,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                padding: "11px 18px",
                border: "1px solid var(--site-primary, #6f1729)",
                background: savedInWishlist
                  ? "var(--site-primary, #6f1729)"
                  : "transparent",
                color: savedInWishlist
                  ? "#ffffff"
                  : "var(--site-primary, #6f1729)",
                fontSize: "11px",
                textTransform: "uppercase",
                letterSpacing: "0.12em",
                cursor: "pointer",
              }}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill={savedInWishlist ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M12 21s-7-4.35-9.33-8.5C.8 9.2 2.4 5.5 6.2 5.5c2.1 0 3.5 1.1 4.3 2.4.8-1.3 2.2-2.4 4.3-2.4 3.8 0 5.4 3.7 3.53 7C19 16.65 12 21 12 21Z" />
              </svg>
              {savedInWishlist ? "Saved in Wishlist" : "Add to Wishlist"}
            </button>
            {/* <button
              type="button"
              disabled={outOfStock}
              onClick={handleAddToCart}
              className={styles.addBtn}
            >
              {outOfStock ? "Out of Stock" : "Add to Bag"}
            </button> */}
          </div>

          {/* {bagMsg && (
            <p className={styles.feedback}>
              {bagMsg}{" "}
              <Link href="/cart" style={{ textDecoration: "underline" }}>
                View Bag
              </Link>
            </p>
          )} */}

          {product.allowsCustomTailoring && (
            <div className={styles.tailoringBox}>
              <button
                type="button"
                className={styles.tailoringToggle}
                onClick={() => setShowTailoring((s) => !s)}
              >
                <span>Bespoke Custom Tailoring Slip (cm)</span>
                <span>{showTailoring ? "Hide" : "Add Measurements +"}</span>
              </button>

              {showTailoring && (
                <form
                  className={styles.tailoringForm}
                  onSubmit={handleSaveTailoring}
                >
                  <input
                    required
                    placeholder="Full Name *"
                    value={tailorForm.customerName}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        customerName: e.target.value,
                      })
                    }
                  />
                  <input
                    required
                    placeholder="Phone (10 digits) *"
                    value={tailorForm.customerPhone}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        customerPhone: e.target.value,
                      })
                    }
                  />
                  <input
                    type="email"
                    placeholder="Email (optional)"
                    className={styles.fullSpan}
                    value={tailorForm.customerEmail}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        customerEmail: e.target.value,
                      })
                    }
                  />

                  {/* UPPER — matches Royal Dulhe Raja tailoring slip */}
                  <span
                    className={styles.fullSpan}
                    style={{
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      letterSpacing: "0.1em",
                      textTransform: "uppercase",
                      color: "var(--site-primary, #6f1729)",
                      marginTop: "0.35rem",
                    }}
                  >
                    UPPER (cm)
                  </span>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="L — Length (cm)"
                    value={tailorForm.kurtaLength}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        kurtaLength: e.target.value,
                      })
                    }
                  />
                  <input
                    required
                    type="number"
                    step="0.1"
                    placeholder="S — Shoulder (cm) *"
                    value={tailorForm.shoulderWidth}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        shoulderWidth: e.target.value,
                      })
                    }
                  />
                  <input
                    required
                    type="number"
                    step="0.1"
                    placeholder="C — Chest (cm) *"
                    value={tailorForm.chest}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, chest: e.target.value })
                    }
                  />
                  <input
                    required
                    type="number"
                    step="0.1"
                    placeholder="A — Arm / Sleeve (cm) *"
                    value={tailorForm.armLength}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        armLength: e.target.value,
                      })
                    }
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="B — Belly / Stomach (cm)"
                    value={tailorForm.belly}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, belly: e.target.value })
                    }
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="N — Neck (cm)"
                    value={tailorForm.neck}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, neck: e.target.value })
                    }
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="H — Upper Hip (cm)"
                    value={tailorForm.upperHip}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        upperHip: e.target.value,
                      })
                    }
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="CB — Cross Back (cm)"
                    value={tailorForm.crossBack}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        crossBack: e.target.value,
                      })
                    }
                  />

                  {/* LOWER — matches Royal Dulhe Raja tailoring slip */}
                  <span
                    className={styles.fullSpan}
                    style={{
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      letterSpacing: "0.1em",
                      textTransform: "uppercase",
                      color: "var(--site-primary, #6f1729)",
                      marginTop: "0.35rem",
                    }}
                  >
                    LOWER (cm)
                  </span>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="L — Lower Length (cm)"
                    value={tailorForm.pyjamaLength}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        pyjamaLength: e.target.value,
                      })
                    }
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="H — Hip (cm)"
                    value={tailorForm.hip}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, hip: e.target.value })
                    }
                  />
                  <input
                    required
                    type="number"
                    step="0.1"
                    placeholder="W — Waist (cm) *"
                    value={tailorForm.waist}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, waist: e.target.value })
                    }
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="TH — Thigh (cm)"
                    value={tailorForm.thigh}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, thigh: e.target.value })
                    }
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="AF — Across Front / Front Rise (cm)"
                    value={tailorForm.af}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, af: e.target.value })
                    }
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="KN — Knee (cm)"
                    value={tailorForm.knee}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, knee: e.target.value })
                    }
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="HF — Half Fly / Hip Fit (cm)"
                    value={tailorForm.hf}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, hf: e.target.value })
                    }
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="B — Bottom / Mori (cm)"
                    value={tailorForm.bottom}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, bottom: e.target.value })
                    }
                  />

                  <span
                    className={styles.fullSpan}
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: 600,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      opacity: 0.75,
                      marginTop: "0.25rem",
                    }}
                  >
                    Turban &amp; Footwear (Optional)
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min={45}
                    max={75}
                    placeholder="Turban / Safa Size (cm, 45–75)"
                    value={tailorForm.turbanSize}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        turbanSize: e.target.value,
                      })
                    }
                  />
                  <input
                    type="text"
                    maxLength={20}
                    placeholder="Foot / Mojari Size (e.g. UK 9)"
                    value={tailorForm.footSize}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, footSize: e.target.value })
                    }
                  />

                  <select
                    className={styles.fullSpan}
                    value={tailorForm.fittingType}
                    onChange={(e) =>
                      setTailorForm({
                        ...tailorForm,
                        fittingType: e.target.value,
                      })
                    }
                  >
                    <option value="SLIM">Slim Fit</option>
                    <option value="REGULAR">Regular Fit</option>
                    <option value="COMFORT">Comfort Fit</option>
                  </select>
                  <textarea
                    rows={2}
                    placeholder="Tailoring notes (e.g. collar style, front-open jacket, sleeve cuff)"
                    className={styles.fullSpan}
                    value={tailorForm.notes}
                    onChange={(e) =>
                      setTailorForm({ ...tailorForm, notes: e.target.value })
                    }
                  />
                  <button type="submit" className={styles.saveTailorBtn}>
                    Save Custom Measurements
                  </button>
                  {tailorStatus && (
                    <p className={`${styles.feedback} ${styles.fullSpan}`}>
                      {tailorStatus}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
