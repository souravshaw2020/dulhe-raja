"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getWishlist, WISHLIST_EVENT } from "@/lib/wishlist";
// import { getCartSessionId } from "@/lib/session";
import styles from "./Navbar.module.css";

export default function Navbar() {
  const [wishlistCount, setWishlistCount] = useState(0);

  useEffect(() => {
    const syncWishlist = () => {
      setWishlistCount(getWishlist().length);
    };
    syncWishlist();
    window.addEventListener(WISHLIST_EVENT, syncWishlist);
    window.addEventListener("storage", syncWishlist);
    return () => {
      window.removeEventListener(WISHLIST_EVENT, syncWishlist);
      window.removeEventListener("storage", syncWishlist);
    };
  }, []);

  // const [cartCount, setCartCount] = useState(0);

  // useEffect(() => {
  //   const loadCount = async () => {
  //     const sessionId = getCartSessionId();
  //     if (!sessionId) return;
  //     try {
  //       const res = await fetch(
  //         `/api/cart?sessionId=${encodeURIComponent(sessionId)}`,
  //       );
  //       if (!res.ok) return;
  //       const data = (await res.json()) as { items?: { quantity: number }[] };
  //       const total = (data.items || []).reduce(
  //         (sum, item) => sum + item.quantity,
  //         0,
  //       );
  //       setCartCount(total);
  //     } catch {
  //       // ignore transient network errors
  //     }
  //   };

  //   loadCount();
  //   window.addEventListener("cart-updated", loadCount);
  //   return () => window.removeEventListener("cart-updated", loadCount);
  // }, []);

  return (
    <>
      <div className={styles.announcement}>
        Wedding season, made unforgettable &nbsp;·&nbsp; Find your perfect fit
      </div>
      <header className={styles.header}>
        <Link
          className={styles.brand}
          href="/"
          prefetch={false}
          aria-label="Dulhe Raja home"
        >
          <Image
            src="/royal-dulhe-raja-icon.png"
            alt="Royal Dulhe Raja Logo"
            width={22}
            height={22}
            priority
            className={styles.brandLogo}
          />
          <span>
            <span className={styles.brandName}>Royal Dulhe Raja</span>
            <span className={styles.brandSub}>The occasion edit</span>
          </span>
        </Link>

        <nav className={styles.nav} aria-label="Main navigation">
          <Link href="/products" prefetch={false}>
            Shop all
          </Link>
          <Link href="/products?category=SHERWANI" prefetch={false}>
            Sherwanis
          </Link>
          <Link href="/products?category=KURTA" prefetch={false}>
            Kurtas
          </Link>
          <Link href="/products?category=PYJAMA" prefetch={false}>
            Pyjamas
          </Link>
          <Link href="/products?category=INDO_WESTERN" prefetch={false}>
            Indo-Western
          </Link>
          {/* <Link href="/track-order">Track Order</Link> */}
        </nav>

        <div className={styles.headerActions}>
          <Link
            href="/products"
            prefetch={false}
            className={styles.iconBtn}
            aria-label="Search products"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 5 5" />
            </svg>
          </Link>
          <Link
            href="/wishlist"
            prefetch={false}
            className={styles.iconBtn}
            aria-label="View wishlist"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill={wishlistCount > 0 ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <path d="M12 21s-7-4.35-9.33-8.5C.8 9.2 2.4 5.5 6.2 5.5c2.1 0 3.5 1.1 4.3 2.4.8-1.3 2.2-2.4 4.3-2.4 3.8 0 5.4 3.7 3.53 7C19 16.65 12 21 12 21Z" />
            </svg>
            <span className={styles.cartCount}>{wishlistCount}</span>
          </Link>
          {/* <Link
            href="/cart"
            className={styles.iconBtn}
            aria-label="View shopping bag"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <path d="M5 8h14l1 13H4L5 8Z" />
              <path d="M9 9V6a3 3 0 0 1 6 0v3" />
            </svg>
            <span className={styles.cartCount}>{cartCount}</span>
          </Link> */}
          <Link href="/admin" prefetch={false} className={styles.adminLink}>
            Admin
          </Link>
        </div>
      </header>
    </>
  );
}
