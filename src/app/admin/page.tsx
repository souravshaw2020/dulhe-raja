"use client";

import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { formatINR } from "@/lib/session";
import styles from "./page.module.css";
import Loader from "@/components/Loader";
import { useToast, type ToastVariant } from "@/components/ToastProvider";
import {
  buildSkuForSize,
  LETTER_SIZES,
  normalizeSizeKey,
  NUMERIC_SIZES,
  STANDARD_SIZES,
} from "@/lib/sizes";

// type AdminTab = "products" | "orders" | "broadcasts" | "csv";
type AdminTab = "products" | "tailoring" | "broadcasts" | "csv";

interface VariantDraft {
  color: string;
  sizes: string[];
  customSizeInput: string;
  sku: string;
  stock: string;
  priceAdjustment: string;
}

interface ImageDraft {
  s3Url: string;
  altText: string;
  isPrimary: boolean;
}

interface ProductRow {
  id: string;
  name: string;
  description: string | null;
  category: string;
  fabricType: string;
  basePrice: string | number;
  discountPercent?: number | null;
  allowsCustomTailoring: boolean;
  variants: {
    id: string;
    color: string;
    size: string;
    sku: string;
    stock: number;
    priceAdjustment: string | number | null;
  }[];
  images: {
    id: string;
    s3Url: string;
    altText: string | null;
    isPrimary: boolean;
  }[];
}

// interface OrderRow {
//   id: string;
//   orderNumber: string;
//   customerName: string;
//   customerPhone: string;
//   totalAmount: string | number;
//   status: string;
//   paymentStatus: string;
//   createdAt: string;
//   items: {
//     id: string;
//     quantity: number;
//     product: { name: string };
//     tailoringProfile: {
//       id: string;
//       chest: string | number;
//       waist: string | number;
//     } | null;
//   }[];
// }

interface DeliveryRow {
  id: string;
  campaignId: string;
  subscriberId?: string | null;
  subscriberName?: string | null;
  subscriberPhone: string;
  channel: "WHATSAPP" | "SMS" | "BOTH";
  status: "SENT" | "DELIVERED" | "READ" | "FAILED";
  messageText: string;
  errorReason?: string | null;
  createdAt: string;
}

interface CampaignRow {
  id: string;
  campaignType: string;
  category?: string | null;
  discountPercent?: number | null;
  title: string;
  message: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  targetUrl?: string | null;
  channel: string;
  sentCount: number;
  failedCount: number;
  deliveries?: DeliveryRow[];
  createdAt: string;
}

interface SubscriberRow {
  id: string;
  name: string | null;
  phone: string;
  whatsappOptIn: boolean;
  smsOptIn: boolean;
  isActive: boolean;
}

interface TailoringProfileRow {
  id: string;
  productId?: string | null;
  product?: {
    id: string;
    name: string;
    category: string;
  } | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  kurtaLength: string | number | null;
  chest: string | number;
  belly?: string | number | null;
  upperHip?: string | number | null;
  shoulderWidth: string | number;
  armLength: string | number;
  neck: string | number | null;
  crossBack?: string | number | null;
  pyjamaLength: string | number | null;
  waist: string | number;
  af?: string | number | null;
  hf?: string | number | null;
  hip: string | number | null;
  thigh?: string | number | null;
  knee?: string | number | null;
  bottom?: string | number | null;
  inseam: string | number | null;
  turbanSize: string | number | null;
  footSize: string | null;
  fittingType: string;
  notes: string | null;
  createdAt: string;
}

const EXPORT_TABLES = [
  "products",
  "variants",
  "images",
  "videos",
  // "orders",
  // "order-items",
  "tailoring",
  "subscribers",
  "campaigns",
  // "cart",
];

const CSV_REQUIRED_HEADERS: Record<string, string> = {
  products:
    "Required columns: name*, category* (SHERWANI | KURTA | PYJAMA | INDO_WESTERN), fabricType*, basePrice* (> 0). Optional: id, description, discountPercent (0–99), allowsCustomTailoring, color, size, sku, stock, s3Url",
  variants:
    "Required columns: productId*, color*, size*, sku* (min 3 chars), stock* (>= 0). Optional: id, priceAdjustment",
  images:
    "Required columns: productId*, s3Url* (valid https:// URL). Optional: id, altText, isPrimary (true/false)",
  subscribers:
    "Required columns: phone* (10–15 digits). Optional: id, name, whatsappOptIn (true/false), smsOptIn (true/false), isActive (true/false)",
  tailoring:
    "Required columns: customerName*, customerPhone*, chest*, waist*, shoulderWidth*, armLength*. Optional: id, customerEmail, kurtaLength, neck, hip, fittingType (SLIM | REGULAR | COMFORT), notes",
};

export default function AdminPage() {
  const { toast } = useToast();
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [loginError, setLoginError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>("products");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const notifyStatus = (msg: string | null, variant: ToastVariant = "info") => {
    setStatusMsg(msg);
    if (msg) toast[variant](msg);
  };

  // Data states
  const [products, setProducts] = useState<ProductRow[]>([]);
  // const [orders, setOrders] = useState<OrderRow[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [msgChannelFilter, setMsgChannelFilter] = useState<
    "ALL" | "WHATSAPP" | "SMS" | "BOTH"
  >("ALL");
  const [msgSearch, setMsgSearch] = useState("");
  const [expandedCampaignId, setExpandedCampaignId] = useState<string | null>(
    null,
  );
  const [subMsgSearch, setSubMsgSearch] = useState("");
  const [subMsgChannel, setSubMsgChannel] = useState<
    "ALL" | "WHATSAPP" | "SMS"
  >("ALL");
  const [subMsgStatus, setSubMsgStatus] = useState<
    "ALL" | "SENT" | "DELIVERED" | "READ" | "FAILED"
  >("ALL");
  const [syncingMsg91Logs, setSyncingMsg91Logs] = useState(false);
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const subscriberCount = subscribers.filter((s) => s.isActive).length;
  const [recipientMode, setRecipientMode] = useState<"ALL" | "SELECTED">("ALL");
  const [selectedSubscriberIds, setSelectedSubscriberIds] = useState<string[]>(
    [],
  );
  const [contactSearch, setContactSearch] = useState("");
  const [manageSubSearch, setManageSubSearch] = useState("");
  const [manageSubFilter, setManageSubFilter] = useState<
    "ALL" | "ACTIVE" | "WHATSAPP" | "SMS" | "INACTIVE"
  >("ALL");
  const [busySubscriberId, setBusySubscriberId] = useState<string | null>(null);
  const [tailoringProfiles, setTailoringProfiles] = useState<
    TailoringProfileRow[]
  >([]);
  const [tailoringSearch, setTailoringSearch] = useState("");
  const [tailoringFitFilter, setTailoringFitFilter] = useState<
    "ALL" | "SLIM" | "REGULAR" | "COMFORT"
  >("ALL");

  // Create Product states
  const [newProd, setNewProd] = useState({
    name: "",
    description: "",
    category: "SHERWANI",
    fabricType: "Velvet",
    basePrice: "",
    discountPercent: "",
    allowsCustomTailoring: true,
  });

  const [variants, setVariants] = useState<VariantDraft[]>([
    {
      color: "Maroon & Gold",
      sizes: ["M", "L", "XL"],
      customSizeInput: "",
      sku: "SHR-VEL-MAR",
      stock: "2",
      priceAdjustment: "",
    },
  ]);

  const [images, setImages] = useState<ImageDraft[]>([
    { s3Url: "", altText: "", isPrimary: true },
  ]);

  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [prodErrors, setProdErrors] = useState<Record<string, string>>({});

  // Edit Existing Product state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editProd, setEditProd] = useState({
    name: "",
    description: "",
    category: "SHERWANI",
    fabricType: "",
    basePrice: "",
    discountPercent: "",
    allowsCustomTailoring: true,
  });
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  // Edit / Add Variant state
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [editVariant, setEditVariant] = useState({
    color: "",
    size: "",
    stock: "0",
    priceAdjustment: "",
  });

  const [addingVariantForProductId, setAddingVariantForProductId] = useState<
    string | null
  >(null);
  const [newVariant, setNewVariant] = useState<{
    color: string;
    sizes: string[];
    customSizeInput: string;
    sku: string;
    stock: string;
    priceAdjustment: string;
  }>({
    color: "",
    sizes: [],
    customSizeInput: "",
    sku: "",
    stock: "1",
    priceAdjustment: "",
  });

  // Broadcast state
  const [broadcast, setBroadcast] = useState({
    campaignType: "NEW_CATEGORY_ARRIVALS",
    channel: "BOTH",
    category: "SHERWANI",
    daysBack: "7",
    discountPercent: "20",
    title: "",
    message: "",
    imageUrl: "",
    videoUrl: "",
    targetUrl: "",
  });
  const [uploadingBroadcastVideo, setUploadingBroadcastVideo] = useState(false);
  const [broadcastErrors, setBroadcastErrors] = useState<
    Record<string, string>
  >({});

  // CSV Import state
  const [importTable, setImportTable] = useState("products");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [syncDelete, setSyncDelete] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);

  const loadAdminData = async () => {
    try {
      // const [prodRes, ordRes, campRes, subRes] = await Promise.all([
      //   fetch("/api/products?limit=50"),
      //   fetch("/api/orders?limit=50"),
      //   fetch("/api/notifications/broadcast"),
      //   fetch("/api/subscribers"),
      // ]);

      const [prodRes, campRes, subRes, tailorRes] = await Promise.all([
        fetch("/api/products?limit=50"),
        // fetch("/api/orders?limit=50"),
        fetch("/api/notifications/broadcast"),
        fetch("/api/subscribers"),
        fetch("/api/custom-tailoring"),
      ]);

      if (prodRes.ok) {
        const pJson = (await prodRes.json()) as { data: ProductRow[] };
        setProducts(pJson.data || []);
      }
      // if (ordRes.ok) {
      //   const oJson = (await ordRes.json()) as { orders: OrderRow[] };
      //   setOrders(oJson.orders || []);
      // }
      if (campRes.ok) {
        setCampaigns((await campRes.json()) as CampaignRow[]);
      }
      if (subRes.ok) {
        setSubscribers((await subRes.json()) as SubscriberRow[]);
      }
      if (tailorRes.ok) {
        setTailoringProfiles((await tailorRes.json()) as TailoringProfileRow[]);
      }
    } catch {
      notifyStatus("Failed to refresh dashboard data.", "error");
    }
  };

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => {
        if (res.ok) {
          setAuthenticated(true);
          loadAdminData();
        }
      })
      .catch(() => undefined)
      .finally(() => setAuthChecked(true));
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!loginForm.email.trim() || !loginForm.password.trim()) {
      const msg = "Both email and password are required.";
      setLoginError(msg);
      toast.warning(msg);
      return;
    }
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      });
      if (!res.ok) {
        const msg = "Invalid email or password.";
        setLoginError(msg);
        toast.error(msg);
        return;
      }
      setAuthenticated(true);
      toast.success("Signed in to Dulhe Raja Admin.");
      await loadAdminData();
    } catch {
      const msg = "Network error signing in.";
      setLoginError(msg);
      toast.error(msg);
    }
  };

  const handleToggleSubscriberField = async (
    sub: SubscriberRow,
    field: "whatsappOptIn" | "smsOptIn" | "isActive",
  ) => {
    setBusySubscriberId(sub.id);
    setStatusMsg(null);
    const nextValue = !sub[field];
    try {
      const res = await fetch(`/api/subscribers/${sub.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: nextValue }),
      });
      const data = (await res.json()) as SubscriberRow & { error?: string };
      if (!res.ok) {
        notifyStatus(data.error || "Failed to update subscriber.", "error");
        return;
      }
      setSubscribers((prev) =>
        prev.map((item) => (item.id === sub.id ? { ...item, ...data } : item)),
      );
      if (field === "isActive" && !nextValue) {
        setSelectedSubscriberIds((prev) => prev.filter((id) => id !== sub.id));
      }
      const label =
        field === "whatsappOptIn"
          ? `WhatsApp ${nextValue ? "enabled" : "disabled"}`
          : field === "smsOptIn"
            ? `SMS ${nextValue ? "enabled" : "disabled"}`
            : nextValue
              ? "Subscriber reactivated"
              : "Subscriber paused";
      notifyStatus(`${label} for ${sub.name || sub.phone}.`, "success");
    } catch {
      notifyStatus("Network error updating subscriber.", "error");
    } finally {
      setBusySubscriberId(null);
    }
  };

  const handleDeleteSubscriber = async (sub: SubscriberRow) => {
    const confirmed = window.confirm(
      `Permanently delete subscriber ${sub.name ? `${sub.name} (${sub.phone})` : sub.phone}? Past campaign delivery logs will remain intact.`,
    );
    if (!confirmed) return;

    setBusySubscriberId(sub.id);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/subscribers/${sub.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notifyStatus(data.error || "Failed to delete subscriber.", "error");
        return;
      }
      setSubscribers((prev) => prev.filter((item) => item.id !== sub.id));
      setSelectedSubscriberIds((prev) => prev.filter((id) => id !== sub.id));
      notifyStatus(`Deleted subscriber ${sub.name || sub.phone}.`, "success");
    } catch {
      notifyStatus("Network error deleting subscriber.", "error");
    } finally {
      setBusySubscriberId(null);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthenticated(false);
    toast.info("Signed out.");
  };

  const addVariantRow = () => {
    setVariants((prev) => [
      ...prev,
      {
        color: prev[0]?.color || "",
        sizes: ["M"],
        customSizeInput: "",
        sku: "",
        stock: "1",
        priceAdjustment: "",
      },
    ]);
  };

  const removeVariantRow = (idx: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateVariantRow = (
    idx: number,
    field: Exclude<keyof VariantDraft, "sizes">,
    value: string,
  ) => {
    setVariants((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)),
    );
  };

  const toggleVariantRowSize = (idx: number, sz: string) => {
    const key = normalizeSizeKey(sz);
    setVariants((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const exists = row.sizes.some((s) => normalizeSizeKey(s) === key);
        return {
          ...row,
          sizes: exists
            ? row.sizes.filter((s) => normalizeSizeKey(s) !== key)
            : [...row.sizes, sz],
        };
      }),
    );
  };

  const setVariantRowSizes = (idx: number, sizes: string[]) => {
    setVariants((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, sizes } : row)),
    );
  };

  const addCustomSizeToVariantRow = (idx: number) => {
    setVariants((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const custom = row.customSizeInput.trim();
        if (!custom) return row;
        const key = normalizeSizeKey(custom);
        const exists = row.sizes.some((s) => normalizeSizeKey(s) === key);
        return {
          ...row,
          sizes: exists ? row.sizes : [...row.sizes, custom],
          customSizeInput: "",
        };
      }),
    );
  };

  const addImageRow = () => {
    setImages((prev) => [
      ...prev,
      { s3Url: "", altText: "", isPrimary: false },
    ]);
  };

  const removeImageRow = (idx: number) => {
    if (images.length <= 1) return;
    setImages((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (!next.some((img) => img.isPrimary) && next[0]) {
        next[0].isPrimary = true;
      }
      return next;
    });
  };

  const setPrimaryImageRow = (idx: number) => {
    setImages((prev) =>
      prev.map((img, i) => ({ ...img, isPrimary: i === idx })),
    );
  };

  const handleImageUploadForRow = async (
    idx: number,
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const MAX_FILE_SIZE_MB = 10;
    const MAX_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
    if (file.size > MAX_BYTES) {
      notifyStatus(
        `Image #${idx + 1} (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the ${MAX_FILE_SIZE_MB} MB limit.`,
        "warning",
      );
      e.target.value = "";
      return;
    }

    setUploadingIdx(idx);
    setStatusMsg(null);

    try {
      const signRes = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          fileSize: file.size,
        }),
      });
      const signData = (await signRes.json()) as {
        signedUrl?: string;
        fileUrl?: string;
        error?: string;
      };
      if (!signRes.ok || !signData.signedUrl || !signData.fileUrl) {
        notifyStatus(signData.error || "Failed to get S3 upload URL.", "error");
        return;
      }

      const putRes = await fetch(signData.signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!putRes.ok) {
        notifyStatus("S3 upload failed. Check bucket CORS settings.", "error");
        return;
      }

      setImages((prev) =>
        prev.map((img, i) =>
          i === idx ? { ...img, s3Url: signData.fileUrl! } : img,
        ),
      );
      notifyStatus(`Image #${idx + 1} uploaded to S3.`, "success");
    } catch {
      notifyStatus("Error uploading image.", "error");
    } finally {
      setUploadingIdx(null);
      e.target.value = "";
    }
  };

  const validateNewProduct = (): boolean => {
    const errs: Record<string, string> = {};

    if (newProd.name.trim().length < 3) {
      errs.name = "Product name must be at least 3 characters.";
    }
    if (!newProd.fabricType.trim()) {
      errs.fabricType = "Fabric type is required.";
    }
    const price = Number(newProd.basePrice);
    if (!newProd.basePrice || Number.isNaN(price) || price <= 0) {
      errs.basePrice = "Base price must be greater than 0.";
    }
    if (newProd.discountPercent.trim() !== "") {
      const disc = Number(newProd.discountPercent);
      if (
        Number.isNaN(disc) ||
        !Number.isInteger(disc) ||
        disc < 0 ||
        disc > 99
      ) {
        errs.discountPercent = "Discount must be a whole number from 0 to 99.";
      }
    }

    const skus = new Set<string>();
    variants.forEach((v, i) => {
      if (!v.color.trim()) errs[`variant_color_${i}`] = "Color is required.";
      if (v.sizes.length === 0) {
        errs[`variant_size_${i}`] = "Select at least one size.";
      }
      if (v.sku.trim().length < 3) {
        errs[`variant_sku_${i}`] = "SKU must be at least 3 characters.";
      } else {
        for (const sz of v.sizes) {
          const generatedSku = buildSkuForSize(v.sku, sz, v.sizes.length);
          if (skus.has(generatedSku)) {
            errs[`variant_sku_${i}`] =
              `Duplicate SKU (${generatedSku}) in form.`;
            break;
          }
          skus.add(generatedSku);
        }
      }
      const st = parseInt(v.stock, 10);
      if (v.stock === "" || Number.isNaN(st) || st < 0) {
        errs[`variant_stock_${i}`] = "Stock must be 0 or more.";
      }
      if (
        v.priceAdjustment.trim() !== "" &&
        Number.isNaN(Number(v.priceAdjustment))
      ) {
        errs[`variant_adj_${i}`] = "Must be a valid number.";
      }
    });

    images.forEach((img, i) => {
      const url = img.s3Url.trim();
      if (!url || (!url.startsWith("https://") && !url.startsWith("http://"))) {
        errs[`image_url_${i}`] =
          "Valid http:// or https:// image URL is required.";
      }
    });

    if (!images.some((img) => img.isPrimary)) {
      errs.images = "Select one image as Primary.";
    }

    setProdErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!validateNewProduct()) {
      notifyStatus(
        "Please fix the highlighted required fields below.",
        "warning",
      );
      return;
    }

    const formattedImages = images.map((img) => ({
      s3Url: img.s3Url.trim(),
      altText: img.altText.trim() || undefined,
      isPrimary: img.isPrimary,
    }));

    const formattedVariants = variants.flatMap((v) =>
      v.sizes.map((sz) => ({
        color: v.color.trim(),
        size: sz.trim(),
        sku: buildSkuForSize(v.sku, sz, v.sizes.length),
        stock: Math.max(0, parseInt(v.stock, 10) || 0),
        ...(v.priceAdjustment.trim() !== ""
          ? { priceAdjustment: Number(v.priceAdjustment) }
          : {}),
      })),
    );

    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newProd.name.trim(),
          description: newProd.description.trim() || undefined,
          category: newProd.category,
          fabricType: newProd.fabricType.trim(),
          basePrice: Number(newProd.basePrice),
          discountPercent:
            newProd.discountPercent.trim() !== ""
              ? Number(newProd.discountPercent)
              : null,
          allowsCustomTailoring: newProd.allowsCustomTailoring,
          variants: formattedVariants,
          images: formattedImages,
        }),
      });

      const data = (await res.json()) as { error?: string; details?: unknown };
      if (!res.ok) {
        notifyStatus(
          data.details
            ? `${data.error}: ${JSON.stringify(data.details)}`
            : data.error || "Failed to create product.",
          "error",
        );
        return;
      }

      setProdErrors({});
      notifyStatus("Product created with all variants and images.", "success");
      setNewProd({
        name: "",
        description: "",
        category: "SHERWANI",
        fabricType: "Velvet",
        basePrice: "",
        discountPercent: "",
        allowsCustomTailoring: true,
      });
      setVariants([
        {
          color: "",
          sizes: ["M"],
          customSizeInput: "",
          sku: "",
          stock: "1",
          priceAdjustment: "",
        },
      ]);
      setImages([{ s3Url: "", altText: "", isPrimary: true }]);
      await loadAdminData();
    } catch {
      notifyStatus("Network error creating product.", "error");
    }
  };

  const startEditingProduct = (p: ProductRow) => {
    setEditingId(p.id);
    setEditErrors({});
    setEditProd({
      name: p.name,
      description: p.description || "",
      category: p.category,
      fabricType: p.fabricType,
      basePrice: String(p.basePrice),
      discountPercent:
        p.discountPercent && p.discountPercent > 0
          ? String(p.discountPercent)
          : "",
      allowsCustomTailoring: p.allowsCustomTailoring,
    });
  };

  const handleSaveEditProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setStatusMsg(null);

    const errs: Record<string, string> = {};
    if (editProd.name.trim().length < 3) {
      errs.name = "Product name must be at least 3 characters.";
    }
    if (!editProd.fabricType.trim()) {
      errs.fabricType = "Fabric type is required.";
    }
    if (!editProd.basePrice || Number(editProd.basePrice) <= 0) {
      errs.basePrice = "Base price must be greater than 0.";
    }
    if (editProd.discountPercent.trim() !== "") {
      const disc = Number(editProd.discountPercent);
      if (
        Number.isNaN(disc) ||
        !Number.isInteger(disc) ||
        disc < 0 ||
        disc > 99
      ) {
        errs.discountPercent = "Discount must be a whole number from 0 to 99.";
      }
    }
    setEditErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      const res = await fetch(`/api/products/${editingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editProd.name.trim(),
          description: editProd.description.trim(),
          category: editProd.category,
          fabricType: editProd.fabricType.trim(),
          basePrice: Number(editProd.basePrice),
          discountPercent:
            editProd.discountPercent.trim() !== ""
              ? Number(editProd.discountPercent)
              : null,
          allowsCustomTailoring: editProd.allowsCustomTailoring,
        }),
      });

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        notifyStatus(data.error || "Failed to update product.", "error");
        return;
      }

      notifyStatus("Product details updated.", "success");
      setEditingId(null);
      await loadAdminData();
    } catch {
      notifyStatus("Network error updating product.", "error");
    }
  };

  const handleDeleteProduct = async (id: string) => {
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/products/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        notifyStatus(data.error || "Failed to delete product.", "error");
        return;
      }
      notifyStatus("Product deleted.", "success");
      await loadAdminData();
    } catch {
      notifyStatus("Network error deleting product.", "error");
    }
  };

  const startEditingVariant = (v: ProductRow["variants"][number]) => {
    setEditingVariantId(v.id);
    setEditVariant({
      color: v.color,
      size: v.size,
      stock: String(v.stock),
      priceAdjustment:
        v.priceAdjustment !== null && v.priceAdjustment !== undefined
          ? String(v.priceAdjustment)
          : "",
    });
  };

  const handleSaveVariant = async (variantId: string) => {
    setStatusMsg(null);
    const parsedStock = parseInt(editVariant.stock, 10);
    if (
      !editVariant.color.trim() ||
      !editVariant.size.trim() ||
      Number.isNaN(parsedStock) ||
      parsedStock < 0
    ) {
      notifyStatus(
        "Variant color, size, and non-negative stock are required.",
        "warning",
      );
      return;
    }

    const adj =
      editVariant.priceAdjustment.trim() !== ""
        ? Number(editVariant.priceAdjustment)
        : null;

    if (adj !== null && Number.isNaN(adj)) {
      notifyStatus("Price adjustment must be a valid number.", "warning");
      return;
    }

    try {
      const res = await fetch(`/api/variants/${variantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          color: editVariant.color.trim(),
          size: editVariant.size.trim(),
          stock: parsedStock,
          priceAdjustment: adj,
        }),
      });

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        notifyStatus(data.error || "Failed to update variant.", "error");
        return;
      }

      setEditingVariantId(null);
      notifyStatus("Variant updated.", "success");
      await loadAdminData();
    } catch {
      notifyStatus("Network error updating variant.", "error");
    }
  };

  const handleDeleteVariant = async (variantId: string) => {
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/variants/${variantId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        notifyStatus(data.error || "Failed to delete variant.", "error");
        return;
      }
      notifyStatus("Variant deleted.", "success");
      await loadAdminData();
    } catch {
      notifyStatus("Network error deleting variant.", "error");
    }
  };

  const toggleNewVariantSize = (sz: string) => {
    const key = normalizeSizeKey(sz);
    setNewVariant((prev) => {
      const exists = prev.sizes.some((s) => normalizeSizeKey(s) === key);
      return {
        ...prev,
        sizes: exists
          ? prev.sizes.filter((s) => normalizeSizeKey(s) !== key)
          : [...prev.sizes, sz],
      };
    });
  };

  const addCustomSizeToNewVariant = () => {
    const custom = newVariant.customSizeInput.trim();
    if (!custom) return;
    const key = normalizeSizeKey(custom);
    setNewVariant((prev) => ({
      ...prev,
      sizes: prev.sizes.some((s) => normalizeSizeKey(s) === key)
        ? prev.sizes
        : [...prev.sizes, custom],
      customSizeInput: "",
    }));
  };

  const handleAddVariantToProduct = async (productId: string) => {
    setStatusMsg(null);
    const parsedStock = parseInt(newVariant.stock, 10);
    if (
      !newVariant.color.trim() ||
      newVariant.sizes.length === 0 ||
      newVariant.sku.trim().length < 3 ||
      Number.isNaN(parsedStock) ||
      parsedStock < 0
    ) {
      notifyStatus(
        "Color, at least one size, SKU (min 3 chars), and non-negative stock are required.",
        "warning",
      );
      return;
    }

    const adj =
      newVariant.priceAdjustment.trim() !== ""
        ? Number(newVariant.priceAdjustment)
        : null;
    if (adj !== null && Number.isNaN(adj)) {
      notifyStatus("Price adjustment must be a valid number.", "warning");
      return;
    }

    try {
      const createdSizes: string[] = [];
      const failedMsgs: string[] = [];

      for (const sz of newVariant.sizes) {
        const sku = buildSkuForSize(
          newVariant.sku,
          sz,
          newVariant.sizes.length,
        );
        const res = await fetch(`/api/products/${productId}/variants`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            color: newVariant.color.trim(),
            size: sz.trim(),
            sku,
            stock: parsedStock,
            priceAdjustment: adj,
          }),
        });

        if (!res.ok) {
          const data = (await res.json()) as { error?: string };
          failedMsgs.push(`${sz} (${sku}): ${data.error || "Failed"}`);
        } else {
          createdSizes.push(sz);
        }
      }

      if (createdSizes.length > 0) {
        await loadAdminData();
      }

      if (failedMsgs.length > 0) {
        notifyStatus(
          createdSizes.length > 0
            ? `Added ${createdSizes.join(", ")}. Failed: ${failedMsgs.join("; ")}`
            : `Failed to add variants: ${failedMsgs.join("; ")}`,
          createdSizes.length > 0 ? "warning" : "error",
        );
        if (createdSizes.length === 0) return;
      } else {
        notifyStatus(
          createdSizes.length === 1
            ? `Variant (${createdSizes[0]}) added.`
            : `Added ${createdSizes.length} size variants (${createdSizes.join(", ")}).`,
          "success",
        );
      }

      setAddingVariantForProductId(null);
      setNewVariant({
        color: "",
        sizes: [],
        customSizeInput: "",
        sku: "",
        stock: "1",
        priceAdjustment: "",
      });
    } catch {
      notifyStatus("Network error adding variant.", "error");
    }
  };

  // const handleOrderUpdate = async (
  //   orderId: string,
  //   patch: { status?: string; paymentStatus?: string },
  // ) => {
  //   setStatusMsg(null);
  //   try {
  //     const res = await fetch(`/api/orders/${orderId}`, {
  //       method: "PATCH",
  //       headers: { "Content-Type": "application/json" },
  //       body: JSON.stringify(patch),
  //     });
  //     if (!res.ok) {
  //       const data = (await res.json()) as { error?: string };
  //       setStatusMsg(data.error || "Failed to update order.");
  //       return;
  //     }
  //     setStatusMsg("Order updated.");
  //     await loadAdminData();
  //   } catch {
  //     setStatusMsg("Network error updating order.");
  //   }
  // };

  const handleDeleteTailoring = async (id: string, customerName: string) => {
    if (!confirm(`Delete custom tailoring profile for ${customerName}?`))
      return;
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/custom-tailoring/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        notifyStatus(
          data.error || "Failed to delete tailoring profile.",
          "error",
        );
        return;
      }
      notifyStatus("Tailoring profile deleted.", "success");
      await loadAdminData();
    } catch {
      notifyStatus("Network error deleting tailoring profile.", "error");
    }
  };

  const handleSyncMsg91Logs = async () => {
    setSyncingMsg91Logs(true);
    try {
      const res = await fetch("/api/notifications/sync-logs", {
        method: "POST",
      });
      const data = (await res.json()) as {
        fetched?: number;
        updated?: number;
        error?: string;
      };
      if (!res.ok) {
        notifyStatus(
          data.error || "Could not sync MSG91 WhatsApp logs.",
          "error",
        );
        return;
      }
      notifyStatus(
        `Synced MSG91 logs: ${data.fetched ?? 0} checked, ${data.updated ?? 0} updated.`,
        "success",
      );
      await loadAdminData();
    } catch {
      notifyStatus("Network error syncing MSG91 logs.", "error");
    } finally {
      setSyncingMsg91Logs(false);
    }
  };

  const handleBroadcastVideoUpload = async (
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const MAX_VIDEO_MB = 16;
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      notifyStatus(
        `Video (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds WhatsApp's ${MAX_VIDEO_MB} MB limit.`,
        "warning",
      );
      e.target.value = "";
      return;
    }

    setUploadingBroadcastVideo(true);
    setStatusMsg(null);
    try {
      const signRes = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type || "video/mp4",
          fileSize: file.size,
        }),
      });
      const signData = (await signRes.json()) as {
        signedUrl?: string;
        fileUrl?: string;
        error?: string;
      };
      if (!signRes.ok || !signData.signedUrl || !signData.fileUrl) {
        notifyStatus(signData.error || "Failed to get S3 upload URL.", "error");
        return;
      }

      const putRes = await fetch(signData.signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "video/mp4" },
        body: file,
      });
      if (!putRes.ok) {
        notifyStatus(
          "S3 video upload failed. Check bucket CORS settings.",
          "error",
        );
        return;
      }

      setBroadcast((prev) => ({ ...prev, videoUrl: signData.fileUrl! }));
      notifyStatus("Promo video uploaded to S3.", "success");
    } catch {
      notifyStatus("Error uploading promo video.", "error");
    } finally {
      setUploadingBroadcastVideo(false);
    }
  };

  const handleSendBroadcast = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    const errs: Record<string, string> = {};
    if (broadcast.campaignType === "NEW_CATEGORY_ARRIVALS") {
      const days = Number(broadcast.daysBack);
      if (!days || days < 1 || days > 90) {
        errs.daysBack = "Days back must be between 1 and 90.";
      }
    } else {
      if (broadcast.title.trim().length < 2) {
        errs.title = "Campaign title is required (min 2 characters).";
      }
      if (broadcast.message.trim().length < 5) {
        errs.message = "Campaign message is required (min 5 characters).";
      }
      if (broadcast.campaignType === "DISCOUNT_SALE") {
        const disc = Number(broadcast.discountPercent);
        if (!disc || disc < 1 || disc > 95) {
          errs.discountPercent = "Discount % is required (1 to 95).";
        }
      }
      if (
        broadcast.imageUrl.trim() &&
        !broadcast.imageUrl.trim().startsWith("http")
      ) {
        errs.imageUrl = "Must be a valid http:// or https:// URL.";
      }
      if (
        broadcast.videoUrl.trim() &&
        !broadcast.videoUrl.trim().startsWith("https://")
      ) {
        errs.videoUrl = "Promo video must be a public https:// MP4 URL.";
      }
      if (
        broadcast.targetUrl.trim() &&
        !broadcast.targetUrl.trim().startsWith("http")
      ) {
        errs.targetUrl = "Must be a valid http:// or https:// URL.";
      }
    }

    if (recipientMode === "SELECTED" && selectedSubscriberIds.length === 0) {
      errs.recipients = "Please select at least one subscriber contact.";
    }

    setBroadcastErrors(errs);
    if (Object.keys(errs).length > 0) return;

    notifyStatus("Sending broadcast...", "info");

    const payload: Record<string, unknown> = {
      campaignType: broadcast.campaignType,
      channel: broadcast.channel,
      ...(recipientMode === "SELECTED"
        ? { subscriberIds: selectedSubscriberIds }
        : {}),
    };

    if (broadcast.campaignType === "NEW_CATEGORY_ARRIVALS") {
      payload.category = broadcast.category;
      payload.daysBack = Number(broadcast.daysBack) || 7;
    } else {
      payload.title = broadcast.title.trim();
      payload.message = broadcast.message.trim();
      if (broadcast.imageUrl.trim())
        payload.imageUrl = broadcast.imageUrl.trim();
      if (broadcast.videoUrl.trim())
        payload.videoUrl = broadcast.videoUrl.trim();
      if (broadcast.targetUrl.trim())
        payload.targetUrl = broadcast.targetUrl.trim();
      if (broadcast.campaignType === "DISCOUNT_SALE") {
        payload.discountPercent = Number(broadcast.discountPercent) || 10;
      }
    }

    try {
      const res = await fetch("/api/notifications/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        sentCount?: number;
        failedCount?: number;
        error?: string;
        details?: unknown;
      };

      if (!res.ok) {
        notifyStatus(
          data.details
            ? `${data.error}: ${JSON.stringify(data.details)}`
            : data.error || "Broadcast failed.",
          "error",
        );
        return;
      }

      notifyStatus(
        `Broadcast sent: ${data.sentCount ?? 0} delivered, ${data.failedCount ?? 0} failed.`,
        (data.failedCount ?? 0) > 0 && (data.sentCount ?? 0) === 0
          ? "warning"
          : "success",
      );
      await loadAdminData();
    } catch {
      notifyStatus("Network error sending broadcast.", "error");
    }
  };

  const handleCsvImport = async (e: FormEvent) => {
    e.preventDefault();
    if (!importFile) {
      const msg = "Please select a .csv file first.";
      setImportResult(msg);
      toast.warning(msg);
      return;
    }
    setImportResult("Importing CSV...");
    toast.info(`Importing ${importTable} CSV...`);

    const formData = new FormData();
    formData.append("file", importFile);
    if (syncDelete) formData.append("syncDelete", "true");

    try {
      const res = await fetch(`/api/import/${importTable}`, {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        imported?: number;
        updated?: number;
        deleted?: number;
        skipped?: number;
        error?: string;
        errors?: { row: number; error: string }[];
      };

      const rowDetails = data.errors
        ?.slice(0, 5)
        .map((err) =>
          err.row > 0 ? `Row ${err.row}: ${err.error}` : err.error,
        )
        .join(" | ");

      if (!res.ok) {
        const errMsg = rowDetails || data.error || "CSV import failed.";
        setImportResult(errMsg);
        toast.error(errMsg);
        return;
      }

      const summary = `Done: ${data.imported ?? 0} imported, ${data.updated ?? 0} updated, ${data.deleted ?? 0} deleted, ${data.skipped ?? 0} skipped.`;
      const fullMsg = rowDetails ? `${summary} (${rowDetails})` : summary;
      setImportResult(fullMsg);
      if ((data.skipped ?? 0) > 0) {
        toast.warning(fullMsg);
      } else {
        toast.success(summary);
      }
      await loadAdminData();
    } catch {
      const netMsg = "Network error importing CSV.";
      setImportResult(netMsg);
      toast.error(netMsg);
    }
  };

  if (!authChecked) {
    return (
      <main className={styles.wrapper}>
        <Loader variant="page" />
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className={styles.wrapper}>
        <form className={styles.loginBox} onSubmit={handleLogin} noValidate>
          <div className={styles.eyebrow}>Dulhe Raja Admin</div>
          <h1 className={styles.title} style={{ marginBottom: "8px" }}>
            Sign In
          </h1>
          <p className={styles.hint} style={{ marginBottom: "18px" }}>
            Fields marked with <span className={styles.req}>*</span> are
            required.
          </p>
          <div
            style={{ display: "flex", flexDirection: "column", gap: "14px" }}
          >
            <div className={styles.field}>
              <label className={styles.fieldLabel}>
                Admin Email<span className={styles.req}>*</span>
              </label>
              <input
                type="email"
                required
                placeholder="admin@dulheraja.com"
                className={styles.input}
                value={loginForm.email}
                onChange={(e) =>
                  setLoginForm({ ...loginForm, email: e.target.value })
                }
              />
            </div>

            <div className={styles.field}>
              <label className={styles.fieldLabel}>
                Password<span className={styles.req}>*</span>
              </label>
              <input
                type="password"
                required
                placeholder="Enter admin password"
                className={styles.input}
                value={loginForm.password}
                onChange={(e) =>
                  setLoginForm({ ...loginForm, password: e.target.value })
                }
              />
            </div>

            {loginError && <p className={styles.fieldError}>{loginError}</p>}
            <button type="submit" className={styles.btn}>
              Sign In
            </button>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className={styles.wrapper}>
      <div className={styles.topbar}>
        <div>
          <div className={styles.eyebrow}>Shree Shyam Creation</div>
          <h1 className={styles.title}>Admin Dashboard</h1>
        </div>
        <div className={styles.topActions}>
          <Link href="/api-docs" className={styles.btnOutline}>
            API Docs
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className={styles.btnOutline}
          >
            Logout
          </button>
        </div>
      </div>

      <div className={styles.tabs}>
        <button
          type="button"
          className={`${styles.tab} ${tab === "products" ? styles.tabActive : ""}`}
          onClick={() => setTab("products")}
        >
          Products ({products.length})
        </button>
        <button
          type="button"
          className={`${styles.tab} ${tab === "tailoring" ? styles.tabActive : ""}`}
          onClick={() => setTab("tailoring")}
        >
          Tailoring ({tailoringProfiles.length})
        </button>
        {/* <button
          type="button"
          className={`${styles.tab} ${tab === "orders" ? styles.tabActive : ""}`}
          onClick={() => setTab("orders")}
        >
          Orders ({orders.length})
        </button> */}
        <button
          type="button"
          className={`${styles.tab} ${tab === "broadcasts" ? styles.tabActive : ""}`}
          onClick={() => setTab("broadcasts")}
        >
          Broadcasts ({subscriberCount} Subscribers)
        </button>
        <button
          type="button"
          className={`${styles.tab} ${tab === "csv" ? styles.tabActive : ""}`}
          onClick={() => setTab("csv")}
        >
          CSV Import / Export
        </button>
      </div>

      {statusMsg && (
        <p className={styles.statusMsg} style={{ marginBottom: "16px" }}>
          {statusMsg}
        </p>
      )}

      {tab === "products" && (
        <>
          <section className={styles.panel}>
            <h2>Add New Product</h2>
            <p className={styles.hint} style={{ marginBottom: "16px" }}>
              Fields marked with <span className={styles.req}>*</span> are
              required. At least 1 variant and 1 primary image are mandatory.
            </p>

            <form
              className={styles.formGrid}
              onSubmit={handleCreateProduct}
              noValidate
            >
              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  Product Name<span className={styles.req}>*</span>
                </label>
                <input
                  required
                  minLength={3}
                  placeholder="e.g. Royal Zardosi Velvet Sherwani"
                  className={`${styles.input} ${prodErrors.name ? styles.inputError : ""}`}
                  value={newProd.name}
                  onChange={(e) =>
                    setNewProd({ ...newProd, name: e.target.value })
                  }
                />
                {prodErrors.name && (
                  <span className={styles.fieldError}>{prodErrors.name}</span>
                )}
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  Category<span className={styles.req}>*</span>
                </label>
                <select
                  className={styles.select}
                  value={newProd.category}
                  onChange={(e) =>
                    setNewProd({ ...newProd, category: e.target.value })
                  }
                >
                  <option value="SHERWANI">SHERWANI</option>
                  <option value="KURTA">KURTA</option>
                  <option value="PYJAMA">PYJAMA</option>
                  <option value="INDO_WESTERN">INDO_WESTERN</option>
                </select>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  Fabric Type<span className={styles.req}>*</span>
                </label>
                <input
                  required
                  list="fabric-suggestions"
                  placeholder="e.g. Velvet, Raw Silk, Art Silk"
                  className={`${styles.input} ${prodErrors.fabricType ? styles.inputError : ""}`}
                  value={newProd.fabricType}
                  onChange={(e) =>
                    setNewProd({ ...newProd, fabricType: e.target.value })
                  }
                />
                {prodErrors.fabricType && (
                  <span className={styles.fieldError}>
                    {prodErrors.fabricType}
                  </span>
                )}
                <datalist id="fabric-suggestions">
                  <option value="Velvet" />
                  <option value="Raw Silk" />
                  <option value="Art Silk" />
                  <option value="Brocade" />
                  <option value="Jacquard Silk" />
                  <option value="Cotton Silk" />
                  <option value="Linen" />
                </datalist>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  Base Price (INR)<span className={styles.req}>*</span>
                </label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="1"
                  placeholder="e.g. 18500"
                  className={`${styles.input} ${prodErrors.basePrice ? styles.inputError : ""}`}
                  value={newProd.basePrice}
                  onChange={(e) =>
                    setNewProd({ ...newProd, basePrice: e.target.value })
                  }
                />
                {prodErrors.basePrice && (
                  <span className={styles.fieldError}>
                    {prodErrors.basePrice}
                  </span>
                )}
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  Discount % (Optional)
                </label>
                <input
                  type="number"
                  min="0"
                  max="99"
                  step="1"
                  placeholder="e.g. 15"
                  className={`${styles.input} ${prodErrors.discountPercent ? styles.inputError : ""}`}
                  value={newProd.discountPercent}
                  onChange={(e) =>
                    setNewProd({ ...newProd, discountPercent: e.target.value })
                  }
                />
                {!prodErrors.discountPercent &&
                  Number(newProd.basePrice) > 0 &&
                  Number(newProd.discountPercent) > 0 &&
                  Number(newProd.discountPercent) < 100 && (
                    <span className={styles.hint}>
                      Discounted price:{" "}
                      {formatINR(
                        Number(newProd.basePrice) *
                          (1 - Number(newProd.discountPercent) / 100),
                      )}{" "}
                      ({newProd.discountPercent}% off)
                    </span>
                  )}
                {prodErrors.discountPercent && (
                  <span className={styles.fieldError}>
                    {prodErrors.discountPercent}
                  </span>
                )}
              </div>

              <div className={styles.full}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    fontSize: "13px",
                    fontWeight: 600,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={newProd.allowsCustomTailoring}
                    onChange={(e) =>
                      setNewProd({
                        ...newProd,
                        allowsCustomTailoring: e.target.checked,
                      })
                    }
                  />
                  Allows Bespoke Custom Tailoring
                </label>
              </div>

              {/* Conditional Info Banner for Custom Tailoring */}
              <div className={styles.infoBox}>
                {newProd.allowsCustomTailoring ? (
                  <>
                    <strong>Custom Tailoring Enabled:</strong> Customers on the
                    product page will see the bespoke measurement form (Chest*,
                    Waist*, Shoulder Width*, Arm Length*, plus optional Kurta
                    Length &amp; Fit Type).
                  </>
                ) : (
                  <>
                    <strong>Ready-to-Wear Mode:</strong> Custom measurement
                    inputs will be hidden on the storefront; customers will only
                    select from the standard size variants below.
                  </>
                )}
              </div>

              <div className={`${styles.field} ${styles.full}`}>
                <label className={styles.fieldLabel}>
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Handcrafted maroon velvet sherwani with heavy gold zardosi embroidery..."
                  className={styles.textarea}
                  value={newProd.description}
                  onChange={(e) =>
                    setNewProd({ ...newProd, description: e.target.value })
                  }
                />
              </div>

              {/* Multi-Variant Builder */}
              <div
                className={styles.full}
                style={{ borderTop: "1px solid #e7daca", paddingTop: "14px" }}
              >
                <div className={styles.sectionHeader}>
                  <div>
                    <strong style={{ fontSize: "13px" }}>
                      Product Variants<span className={styles.req}>*</span>
                    </strong>
                    <span className={styles.hint} style={{ display: "block" }}>
                      Color*, Size*, Unique SKU* (min 3 chars), and Stock*
                      (&gt;= 0) are required for every row.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={addVariantRow}
                    className={styles.btnOutline}
                  >
                    + Add Variant Row
                  </button>
                </div>

                {variants.map((v, idx) => {
                  const customSelected = v.sizes.filter(
                    (s) =>
                      !STANDARD_SIZES.some(
                        (std) => normalizeSizeKey(std) === normalizeSizeKey(s),
                      ),
                  );
                  const allRowPills = [...STANDARD_SIZES, ...customSelected];
                  return (
                    <div key={idx} className={styles.variantRow}>
                      <div className={styles.field}>
                        <label className={styles.fieldLabel}>
                          Color<span className={styles.req}>*</span>
                        </label>
                        <input
                          required
                          placeholder="Maroon & Gold"
                          className={`${styles.input} ${prodErrors[`variant_color_${idx}`] ? styles.inputError : ""}`}
                          value={v.color}
                          onChange={(e) =>
                            updateVariantRow(idx, "color", e.target.value)
                          }
                        />
                        {prodErrors[`variant_color_${idx}`] && (
                          <span className={styles.fieldError}>
                            {prodErrors[`variant_color_${idx}`]}
                          </span>
                        )}
                      </div>

                      <div className={styles.field}>
                        <label className={styles.fieldLabel}>
                          SKU {v.sizes.length > 1 ? "Prefix" : ""}
                          <span className={styles.req}>*</span>
                        </label>
                        <input
                          required
                          minLength={3}
                          placeholder="SHR-VEL-MAR"
                          className={`${styles.input} ${prodErrors[`variant_sku_${idx}`] ? styles.inputError : ""}`}
                          value={v.sku}
                          onChange={(e) =>
                            updateVariantRow(idx, "sku", e.target.value)
                          }
                        />
                        {v.sizes.length > 1 && v.sku.trim().length >= 3 && (
                          <span className={styles.hint}>
                            Creates {v.sizes.length} SKUs:{" "}
                            {v.sizes
                              .slice(0, 3)
                              .map((sz) =>
                                buildSkuForSize(v.sku, sz, v.sizes.length),
                              )
                              .join(", ")}
                            {v.sizes.length > 3 ? "…" : ""}
                          </span>
                        )}
                        {prodErrors[`variant_sku_${idx}`] && (
                          <span className={styles.fieldError}>
                            {prodErrors[`variant_sku_${idx}`]}
                          </span>
                        )}
                      </div>

                      <div className={styles.field}>
                        <label className={styles.fieldLabel}>
                          Stock / Size<span className={styles.req}>*</span>
                        </label>
                        <input
                          required
                          type="number"
                          min="0"
                          placeholder="2"
                          className={`${styles.input} ${prodErrors[`variant_stock_${idx}`] ? styles.inputError : ""}`}
                          value={v.stock}
                          onChange={(e) =>
                            updateVariantRow(idx, "stock", e.target.value)
                          }
                        />
                        {prodErrors[`variant_stock_${idx}`] && (
                          <span className={styles.fieldError}>
                            {prodErrors[`variant_stock_${idx}`]}
                          </span>
                        )}
                      </div>

                      <div className={styles.field}>
                        <label className={styles.fieldLabel}>
                          +Price Adj (Opt)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="e.g. 1000"
                          className={`${styles.input} ${prodErrors[`variant_adj_${idx}`] ? styles.inputError : ""}`}
                          value={v.priceAdjustment}
                          onChange={(e) =>
                            updateVariantRow(
                              idx,
                              "priceAdjustment",
                              e.target.value,
                            )
                          }
                        />
                        {prodErrors[`variant_adj_${idx}`] && (
                          <span className={styles.fieldError}>
                            {prodErrors[`variant_adj_${idx}`]}
                          </span>
                        )}
                      </div>

                      {variants.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeVariantRow(idx)}
                          className={`${styles.btnDanger} ${styles.variantRemoveBtn}`}
                        >
                          Remove
                        </button>
                      )}

                      <div className={styles.variantSizesFull}>
                        <div className={styles.sizeHeaderRow}>
                          <label className={styles.fieldLabel}>
                            Available Sizes (Multi-Select)
                            <span className={styles.req}>*</span>{" "}
                            <span className={styles.hint}>
                              ({v.sizes.length} selected)
                            </span>
                          </label>
                          <div className={styles.sizeQuickActions}>
                            <button
                              type="button"
                              className={styles.sizeQuickBtn}
                              onClick={() =>
                                setVariantRowSizes(idx, [...LETTER_SIZES])
                              }
                            >
                              S–XXL
                            </button>
                            <button
                              type="button"
                              className={styles.sizeQuickBtn}
                              onClick={() =>
                                setVariantRowSizes(idx, [...NUMERIC_SIZES])
                              }
                            >
                              36–46
                            </button>
                            <button
                              type="button"
                              className={styles.sizeQuickBtn}
                              onClick={() => setVariantRowSizes(idx, [])}
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        <div className={styles.sizePillRow}>
                          {allRowPills.map((sz) => {
                            const active = v.sizes.some(
                              (s) =>
                                normalizeSizeKey(s) === normalizeSizeKey(sz),
                            );
                            return (
                              <button
                                key={sz}
                                type="button"
                                aria-pressed={active}
                                onClick={() => toggleVariantRowSize(idx, sz)}
                                className={`${styles.sizePill} ${active ? styles.sizePillActive : ""}`}
                              >
                                {sz}
                              </button>
                            );
                          })}
                        </div>

                        <div className={styles.customSizeRow}>
                          <input
                            placeholder="Custom size (e.g. 48)"
                            className={styles.input}
                            value={v.customSizeInput}
                            onChange={(e) =>
                              updateVariantRow(
                                idx,
                                "customSizeInput",
                                e.target.value,
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addCustomSizeToVariantRow(idx);
                              }
                            }}
                          />
                          <button
                            type="button"
                            className={styles.btnOutline}
                            onClick={() => addCustomSizeToVariantRow(idx)}
                          >
                            + Add
                          </button>
                        </div>

                        {prodErrors[`variant_size_${idx}`] && (
                          <span className={styles.fieldError}>
                            {prodErrors[`variant_size_${idx}`]}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Multi-Image Builder */}
              <div
                className={styles.full}
                style={{ borderTop: "1px solid #e7daca", paddingTop: "14px" }}
              >
                <div className={styles.sectionHeader}>
                  <div>
                    <strong style={{ fontSize: "13px" }}>
                      Product Images<span className={styles.req}>*</span>
                    </strong>
                    <span className={styles.hint} style={{ display: "block" }}>
                      Upload a JPEG/PNG/WebP/AVIF (max 10 MB) to S3 or paste a
                      full https:// URL. One image must be marked Primary*.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={addImageRow}
                    className={styles.btnOutline}
                  >
                    + Add Image Row
                  </button>
                </div>

                {prodErrors.images && (
                  <p className={styles.fieldError}>{prodErrors.images}</p>
                )}

                {images.map((img, idx) => (
                  <div key={idx} className={styles.imageRow}>
                    <div className={styles.field}>
                      <label className={styles.fieldLabel}>
                        Image URL<span className={styles.req}>*</span>
                      </label>
                      <input
                        required
                        type="url"
                        placeholder="https://..."
                        className={`${styles.input} ${prodErrors[`image_url_${idx}`] ? styles.inputError : ""}`}
                        value={img.s3Url}
                        onChange={(e) =>
                          setImages((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, s3Url: e.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                      {prodErrors[`image_url_${idx}`] && (
                        <span className={styles.fieldError}>
                          {prodErrors[`image_url_${idx}`]}
                        </span>
                      )}
                    </div>

                    <div className={styles.field}>
                      <label className={styles.fieldLabel}>
                        Alt Text (Opt)
                      </label>
                      <input
                        placeholder="e.g. Front view of sherwani"
                        className={styles.input}
                        value={img.altText}
                        onChange={(e) =>
                          setImages((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, altText: e.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                    </div>

                    <label className={styles.imageRowPrimary}>
                      <input
                        type="radio"
                        name="primaryImage"
                        checked={img.isPrimary}
                        onChange={() => setPrimaryImageRow(idx)}
                      />
                      Primary<span className={styles.req}>*</span>
                    </label>

                    <label
                      className={`${styles.btnOutline} ${styles.imageRowAction}`}
                      style={{
                        cursor: "pointer",
                        textAlign: "center",
                      }}
                    >
                      {uploadingIdx === idx ? "Uploading..." : "Upload S3"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        style={{ display: "none" }}
                        onChange={(e) => handleImageUploadForRow(idx, e)}
                      />
                    </label>

                    {images.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeImageRow(idx)}
                        className={`${styles.btnDanger} ${styles.imageRowAction}`}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button type="submit" className={`${styles.btn} ${styles.full}`}>
                Create Product
              </button>
            </form>
          </section>

          {editingId && (
            <section className={styles.panel}>
              <h2>Edit Product Details</h2>
              <form
                className={styles.formGrid}
                onSubmit={handleSaveEditProduct}
                noValidate
              >
                <div className={styles.field}>
                  <label className={styles.fieldLabel}>
                    Product Name<span className={styles.req}>*</span>
                  </label>
                  <input
                    required
                    minLength={3}
                    className={`${styles.input} ${editErrors.name ? styles.inputError : ""}`}
                    value={editProd.name}
                    onChange={(e) =>
                      setEditProd({ ...editProd, name: e.target.value })
                    }
                  />
                  {editErrors.name && (
                    <span className={styles.fieldError}>{editErrors.name}</span>
                  )}
                </div>

                <div className={styles.field}>
                  <label className={styles.fieldLabel}>
                    Category<span className={styles.req}>*</span>
                  </label>
                  <select
                    className={styles.select}
                    value={editProd.category}
                    onChange={(e) =>
                      setEditProd({ ...editProd, category: e.target.value })
                    }
                  >
                    <option value="SHERWANI">SHERWANI</option>
                    <option value="KURTA">KURTA</option>
                    <option value="PYJAMA">PYJAMA</option>
                    <option value="INDO_WESTERN">INDO_WESTERN</option>
                  </select>
                </div>

                <div className={styles.field}>
                  <label className={styles.fieldLabel}>
                    Fabric Type<span className={styles.req}>*</span>
                  </label>
                  <input
                    required
                    list="fabric-suggestions"
                    placeholder="e.g. Velvet, Raw Silk, Art Silk"
                    className={`${styles.input} ${editErrors.fabricType ? styles.inputError : ""}`}
                    value={editProd.fabricType}
                    onChange={(e) =>
                      setEditProd({ ...editProd, fabricType: e.target.value })
                    }
                  />
                  {editErrors.fabricType && (
                    <span className={styles.fieldError}>
                      {editErrors.fabricType}
                    </span>
                  )}
                </div>

                <div className={styles.field}>
                  <label className={styles.fieldLabel}>
                    Base Price (INR)<span className={styles.req}>*</span>
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    className={`${styles.input} ${editErrors.basePrice ? styles.inputError : ""}`}
                    value={editProd.basePrice}
                    onChange={(e) =>
                      setEditProd({ ...editProd, basePrice: e.target.value })
                    }
                  />
                  {editErrors.basePrice && (
                    <span className={styles.fieldError}>
                      {editErrors.basePrice}
                    </span>
                  )}
                </div>

                <div className={styles.field}>
                  <label className={styles.fieldLabel}>
                    Discount % (Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="99"
                    step="1"
                    placeholder="e.g. 15 (leave blank for none)"
                    className={`${styles.input} ${editErrors.discountPercent ? styles.inputError : ""}`}
                    value={editProd.discountPercent}
                    onChange={(e) =>
                      setEditProd({
                        ...editProd,
                        discountPercent: e.target.value,
                      })
                    }
                  />
                  {!editErrors.discountPercent &&
                    Number(editProd.basePrice) > 0 &&
                    Number(editProd.discountPercent) > 0 &&
                    Number(editProd.discountPercent) < 100 && (
                      <span className={styles.hint}>
                        Discounted price:{" "}
                        {formatINR(
                          Number(editProd.basePrice) *
                            (1 - Number(editProd.discountPercent) / 100),
                        )}{" "}
                        ({editProd.discountPercent}% off)
                      </span>
                    )}
                  {editErrors.discountPercent && (
                    <span className={styles.fieldError}>
                      {editErrors.discountPercent}
                    </span>
                  )}
                </div>

                <label
                  className={styles.full}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    fontSize: "13px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={editProd.allowsCustomTailoring}
                    onChange={(e) =>
                      setEditProd({
                        ...editProd,
                        allowsCustomTailoring: e.target.checked,
                      })
                    }
                  />
                  Allows Custom Tailoring
                </label>

                <div className={`${styles.field} ${styles.full}`}>
                  <label className={styles.fieldLabel}>
                    Description (Optional)
                  </label>
                  <textarea
                    rows={2}
                    className={styles.textarea}
                    value={editProd.description}
                    onChange={(e) =>
                      setEditProd({ ...editProd, description: e.target.value })
                    }
                  />
                </div>

                <div
                  className={styles.full}
                  style={{ display: "flex", gap: "10px" }}
                >
                  <button type="submit" className={styles.btn}>
                    Save Changes
                  </button>
                  <button
                    type="button"
                    className={styles.btnOutline}
                    onClick={() => setEditingId(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className={styles.panel}>
            <h2>Catalog Inventory</h2>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Variants &amp; Stock</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => {
                    const primaryImg =
                      p.images.find((img) => img.isPrimary) ?? p.images[0];
                    return (
                      <tr key={p.id}>
                        <td>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "12px",
                              minWidth: "220px",
                            }}
                          >
                            <Link
                              href={`/products/${p.id}`}
                              target="_blank"
                              title={`View ${p.name}`}
                              style={{
                                width: "52px",
                                height: "64px",
                                flexShrink: 0,
                                border: "1px solid #e7daca",
                                background: "#f4eadf",
                                overflow: "hidden",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              {primaryImg?.s3Url ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={primaryImg.s3Url}
                                  alt={primaryImg.altText || p.name}
                                  loading="lazy"
                                  style={{
                                    width: "100%",
                                    height: "100%",
                                    objectFit: "cover",
                                    display: "block",
                                  }}
                                />
                              ) : (
                                <span
                                  style={{
                                    fontSize: "10px",
                                    color: "#9a8679",
                                    textAlign: "center",
                                    lineHeight: 1.2,
                                  }}
                                >
                                  No img
                                </span>
                              )}
                            </Link>
                            <div style={{ minWidth: 0 }}>
                              <strong>{p.name}</strong>
                              <div
                                style={{ fontSize: "11px", color: "#7b665b" }}
                              >
                                {p.fabricType} ·{" "}
                                {p.allowsCustomTailoring
                                  ? "Custom Tailoring"
                                  : "Ready-to-Wear"}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>{p.category.replace("_", " ")}</td>
                        <td>
                          {p.discountPercent && p.discountPercent > 0 ? (
                            <div>
                              <div style={{ fontWeight: 600 }}>
                                {formatINR(
                                  Number(p.basePrice) *
                                    (1 - p.discountPercent / 100),
                                )}
                              </div>
                              <div
                                style={{
                                  fontSize: "11px",
                                  color: "#7b665b",
                                  display: "flex",
                                  gap: "6px",
                                  alignItems: "center",
                                }}
                              >
                                <span
                                  style={{ textDecoration: "line-through" }}
                                >
                                  {formatINR(p.basePrice)}
                                </span>
                                <span
                                  style={{
                                    color: "#1f6f43",
                                    fontWeight: 600,
                                  }}
                                >
                                  {p.discountPercent}% OFF
                                </span>
                              </div>
                            </div>
                          ) : (
                            formatINR(p.basePrice)
                          )}
                        </td>
                        <td>
                          {p.variants.map((v) => (
                            <div
                              key={v.id}
                              style={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: "6px",
                                alignItems: "center",
                                marginBottom: "8px",
                                paddingBottom: "6px",
                                borderBottom: "1px dashed #efe6da",
                              }}
                            >
                              {editingVariantId === v.id ? (
                                <>
                                  <input
                                    placeholder="Color"
                                    value={editVariant.color}
                                    onChange={(e) =>
                                      setEditVariant({
                                        ...editVariant,
                                        color: e.target.value,
                                      })
                                    }
                                    style={{
                                      width: "100px",
                                      padding: "3px 6px",
                                      border: "1px solid #d9c8b7",
                                    }}
                                  />
                                  <input
                                    placeholder="Size"
                                    value={editVariant.size}
                                    onChange={(e) =>
                                      setEditVariant({
                                        ...editVariant,
                                        size: e.target.value,
                                      })
                                    }
                                    style={{
                                      width: "54px",
                                      padding: "3px 6px",
                                      border: "1px solid #d9c8b7",
                                    }}
                                  />
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="Stock"
                                    value={editVariant.stock}
                                    onChange={(e) =>
                                      setEditVariant({
                                        ...editVariant,
                                        stock: e.target.value,
                                      })
                                    }
                                    style={{
                                      width: "60px",
                                      padding: "3px 6px",
                                      border: "1px solid #d9c8b7",
                                    }}
                                  />
                                  <input
                                    type="number"
                                    step="0.01"
                                    placeholder="+Adj"
                                    value={editVariant.priceAdjustment}
                                    onChange={(e) =>
                                      setEditVariant({
                                        ...editVariant,
                                        priceAdjustment: e.target.value,
                                      })
                                    }
                                    style={{
                                      width: "76px",
                                      padding: "3px 6px",
                                      border: "1px solid #d9c8b7",
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className={styles.btnOutline}
                                    onClick={() => handleSaveVariant(v.id)}
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    className={styles.btnOutline}
                                    onClick={() => setEditingVariantId(null)}
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <span>
                                    {v.color} / {v.size} ({v.sku})
                                    {v.priceAdjustment
                                      ? ` +${formatINR(v.priceAdjustment)}`
                                      : ""}{" "}
                                    · Stock: <strong>{v.stock}</strong>
                                  </span>
                                  <button
                                    type="button"
                                    className={styles.btnOutline}
                                    onClick={() => startEditingVariant(v)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className={styles.btnDanger}
                                    onClick={() => handleDeleteVariant(v.id)}
                                  >
                                    Delete
                                  </button>
                                </>
                              )}
                            </div>
                          ))}

                          {addingVariantForProductId === p.id ? (
                            <div className={styles.inlineAddVariantBox}>
                              <div
                                style={{
                                  display: "flex",
                                  flexWrap: "wrap",
                                  gap: "6px",
                                }}
                              >
                                <input
                                  placeholder="Color*"
                                  value={newVariant.color}
                                  onChange={(e) =>
                                    setNewVariant({
                                      ...newVariant,
                                      color: e.target.value,
                                    })
                                  }
                                  style={{
                                    width: "110px",
                                    padding: "4px 6px",
                                    border: "1px solid #d9c8b7",
                                  }}
                                />
                                <input
                                  placeholder={
                                    newVariant.sizes.length > 1
                                      ? "SKU Prefix*"
                                      : "SKU*"
                                  }
                                  value={newVariant.sku}
                                  onChange={(e) =>
                                    setNewVariant({
                                      ...newVariant,
                                      sku: e.target.value,
                                    })
                                  }
                                  style={{
                                    width: "120px",
                                    padding: "4px 6px",
                                    border: "1px solid #d9c8b7",
                                  }}
                                />
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="Stock*"
                                  value={newVariant.stock}
                                  onChange={(e) =>
                                    setNewVariant({
                                      ...newVariant,
                                      stock: e.target.value,
                                    })
                                  }
                                  style={{
                                    width: "64px",
                                    padding: "4px 6px",
                                    border: "1px solid #d9c8b7",
                                  }}
                                />
                                <input
                                  type="number"
                                  step="0.01"
                                  placeholder="+Adj"
                                  value={newVariant.priceAdjustment}
                                  onChange={(e) =>
                                    setNewVariant({
                                      ...newVariant,
                                      priceAdjustment: e.target.value,
                                    })
                                  }
                                  style={{
                                    width: "70px",
                                    padding: "4px 6px",
                                    border: "1px solid #d9c8b7",
                                  }}
                                />
                              </div>

                              <div className={styles.sizePillRow}>
                                {[
                                  ...STANDARD_SIZES,
                                  ...newVariant.sizes.filter(
                                    (s) =>
                                      !STANDARD_SIZES.some(
                                        (std) =>
                                          normalizeSizeKey(std) ===
                                          normalizeSizeKey(s),
                                      ),
                                  ),
                                ].map((sz) => {
                                  const active = newVariant.sizes.some(
                                    (s) =>
                                      normalizeSizeKey(s) ===
                                      normalizeSizeKey(sz),
                                  );
                                  return (
                                    <button
                                      key={sz}
                                      type="button"
                                      aria-pressed={active}
                                      onClick={() => toggleNewVariantSize(sz)}
                                      className={`${styles.sizePill} ${active ? styles.sizePillActive : ""}`}
                                    >
                                      {sz}
                                    </button>
                                  );
                                })}
                              </div>

                              <div
                                style={{
                                  display: "flex",
                                  flexWrap: "wrap",
                                  gap: "6px",
                                  alignItems: "center",
                                }}
                              >
                                <input
                                  placeholder="Custom size"
                                  value={newVariant.customSizeInput}
                                  onChange={(e) =>
                                    setNewVariant({
                                      ...newVariant,
                                      customSizeInput: e.target.value,
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      addCustomSizeToNewVariant();
                                    }
                                  }}
                                  style={{
                                    width: "110px",
                                    padding: "4px 6px",
                                    border: "1px solid #d9c8b7",
                                  }}
                                />
                                <button
                                  type="button"
                                  className={styles.btnOutline}
                                  onClick={addCustomSizeToNewVariant}
                                >
                                  + Custom
                                </button>
                                <button
                                  type="button"
                                  className={styles.btn}
                                  onClick={() =>
                                    handleAddVariantToProduct(p.id)
                                  }
                                >
                                  Add
                                  {newVariant.sizes.length > 1
                                    ? ` (${newVariant.sizes.length})`
                                    : ""}
                                </button>
                                <button
                                  type="button"
                                  className={styles.btnOutline}
                                  onClick={() =>
                                    setAddingVariantForProductId(null)
                                  }
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className={styles.btnOutline}
                              onClick={() => {
                                setAddingVariantForProductId(p.id);
                                setNewVariant({
                                  color: p.variants[0]?.color || "",
                                  sizes: [],
                                  customSizeInput: "",
                                  sku: "",
                                  stock: "1",
                                  priceAdjustment: "",
                                });
                              }}
                            >
                              + Add Variant(s)
                            </button>
                          )}
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button
                              type="button"
                              className={styles.btnOutline}
                              onClick={() => startEditingProduct(p)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className={styles.btnDanger}
                              onClick={() => handleDeleteProduct(p.id)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* {tab === "orders" && (
        <section className={styles.panel}>
          <h2>Orders &amp; Tailoring</h2>
          <p className={styles.hint} style={{ marginBottom: "14px" }}>
            Note: Setting an order status to <strong>CANCELLED</strong>{" "}
            automatically restores variant stock in PostgreSQL.
          </p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Items &amp; Tailoring</th>
                  <th>Total</th>
                  <th>Order Status*</th>
                  <th>Payment*</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((ord) => (
                  <tr key={ord.id}>
                    <td>
                      <strong>{ord.orderNumber}</strong>
                    </td>
                    <td>
                      {ord.customerName}
                      <div style={{ fontSize: "11px", color: "#7b665b" }}>
                        {ord.customerPhone}
                      </div>
                    </td>
                    <td>
                      {ord.items.map((it) => (
                        <div key={it.id} style={{ marginBottom: "4px" }}>
                          {it.product.name} × {it.quantity}
                          {it.tailoringProfile && (
                            <span
                              style={{
                                display: "block",
                                fontSize: "11px",
                                color: "var(--site-primary)",
                              }}
                            >
                              Tailoring: Chest{" "}
                              {String(it.tailoringProfile.chest)}&quot;, Waist{" "}
                              {String(it.tailoringProfile.waist)}&quot;
                            </span>
                          )}
                        </div>
                      ))}
                    </td>
                    <td>{formatINR(ord.totalAmount)}</td>
                    <td>
                      <select
                        className={styles.select}
                        value={ord.status}
                        onChange={(e) =>
                          handleOrderUpdate(ord.id, { status: e.target.value })
                        }
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="CONFIRMED">CONFIRMED</option>
                        <option value="IN_TAILORING">IN_TAILORING</option>
                        <option value="SHIPPED">SHIPPED</option>
                        <option value="DELIVERED">DELIVERED</option>
                        <option value="CANCELLED">CANCELLED</option>
                      </select>
                    </td>
                    <td>
                      <select
                        className={styles.select}
                        value={ord.paymentStatus}
                        onChange={(e) =>
                          handleOrderUpdate(ord.id, {
                            paymentStatus: e.target.value,
                          })
                        }
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="PAID">PAID</option>
                        <option value="FAILED">FAILED</option>
                        <option value="REFUNDED">REFUNDED</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )} */}

      {tab === "tailoring" && (
        <section className={styles.panel}>
          <h2>Custom Tailoring Measurements</h2>
          <p className={styles.hint} style={{ marginBottom: "14px" }}>
            Measurements submitted by customers and viewers from product pages
            (in cm).
          </p>

          <div className={styles.msgToolbar}>
            <div className={styles.msgFilters}>
              {(["ALL", "SLIM", "REGULAR", "COMFORT"] as const).map((fit) => (
                <button
                  key={fit}
                  type="button"
                  onClick={() => setTailoringFitFilter(fit)}
                  className={`${styles.tab} ${
                    tailoringFitFilter === fit ? styles.tabActive : ""
                  }`}
                >
                  {fit === "ALL" ? `All (${tailoringProfiles.length})` : fit}
                </button>
              ))}
            </div>
            <input
              type="search"
              placeholder="Search name, phone, email, or notes..."
              className={styles.input}
              style={{ maxWidth: "280px" }}
              value={tailoringSearch}
              onChange={(e) => setTailoringSearch(e.target.value)}
            />
          </div>

          {(() => {
            const q = tailoringSearch.trim().toLowerCase();
            const filtered = tailoringProfiles.filter((p) => {
              const matchesFit =
                tailoringFitFilter === "ALL" ||
                p.fittingType === tailoringFitFilter;
              const matchesSearch =
                !q ||
                p.customerName.toLowerCase().includes(q) ||
                p.customerPhone.toLowerCase().includes(q) ||
                (p.customerEmail || "").toLowerCase().includes(q) ||
                (p.product?.name || "").toLowerCase().includes(q) ||
                (p.notes || "").toLowerCase().includes(q);
              return matchesFit && matchesSearch;
            });

            if (filtered.length === 0) {
              return (
                <p className={styles.hint}>
                  {tailoringProfiles.length === 0
                    ? "No custom tailoring measurements submitted yet."
                    : "No measurements match your current search or filter."}
                </p>
              );
            }

            return (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Product</th>
                      <th>UPPER (cm)</th>
                      <th>LOWER (cm)</th>
                      <th>Turban &amp; Foot</th>
                      <th>Fit &amp; Notes</th>
                      <th>Submitted</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.customerName}</strong>
                          <div className={styles.hint}>{p.customerPhone}</div>
                          {p.customerEmail && (
                            <div className={styles.hint}>{p.customerEmail}</div>
                          )}
                        </td>
                        <td>
                          {p.product ? (
                            <>
                              <Link
                                href={`/products/${p.product.id}`}
                                target="_blank"
                                style={{
                                  fontWeight: 600,
                                  color: "var(--site-primary)",
                                  textDecoration: "underline",
                                }}
                              >
                                {p.product.name}
                              </Link>
                              <div className={styles.hint}>
                                {p.product.category.replace("_", " ")}
                              </div>
                            </>
                          ) : (
                            <span className={styles.hint}>
                              General / Unlinked
                            </span>
                          )}
                        </td>
                        <td>
                          {p.kurtaLength && (
                            <div>L (Length): {p.kurtaLength} cm</div>
                          )}
                          <div>C (Chest): {p.chest} cm</div>
                          {p.belly && <div>B (Belly): {p.belly} cm</div>}
                          {p.upperHip && (
                            <div>H (Upper Hip): {p.upperHip} cm</div>
                          )}
                          <div>S (Shoulder): {p.shoulderWidth} cm</div>
                          <div>A (Arm / Sleeve): {p.armLength} cm</div>
                          {p.neck && <div>N (Neck): {p.neck} cm</div>}
                          {p.crossBack && (
                            <div>CB (Cross Back): {p.crossBack} cm</div>
                          )}
                        </td>
                        <td>
                          {p.pyjamaLength && (
                            <div>L (Lower Length): {p.pyjamaLength} cm</div>
                          )}
                          <div>W (Waist): {p.waist} cm</div>
                          {p.af && (
                            <div>AF (Across Front / Front Rise): {p.af} cm</div>
                          )}
                          {p.hf && (
                            <div>HF (Half Fly / Hip Fit): {p.hf} cm</div>
                          )}
                          {p.hip && <div>H (Hip): {p.hip} cm</div>}
                          {p.thigh && <div>TH (Thigh): {p.thigh} cm</div>}
                          {p.knee && <div>KN (Knee): {p.knee} cm</div>}
                          {p.bottom && (
                            <div>B (Bottom / Mori): {p.bottom} cm</div>
                          )}
                          {p.inseam && <div>Inseam: {p.inseam} cm</div>}
                        </td>
                        <td>
                          {!p.turbanSize && !p.footSize ? (
                            <span className={styles.hint}>—</span>
                          ) : (
                            <>
                              {p.turbanSize && (
                                <div>
                                  Turban (Safa / Pagdi): {p.turbanSize} cm
                                </div>
                              )}
                              {p.footSize && (
                                <div>Foot (Mojari / Jutti): {p.footSize}</div>
                              )}
                            </>
                          )}
                        </td>
                        <td style={{ maxWidth: "220px" }}>
                          <span className={styles.badgeBoth}>
                            {p.fittingType}
                          </span>
                          {p.notes && (
                            <div
                              className={styles.hint}
                              style={{ marginTop: "6px" }}
                            >
                              {p.notes}
                            </div>
                          )}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {new Date(p.createdAt).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </td>
                        <td>
                          <button
                            type="button"
                            className={styles.btnDanger}
                            onClick={() =>
                              handleDeleteTailoring(p.id, p.customerName)
                            }
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </section>
      )}

      {tab === "broadcasts" && (
        <>
          <section className={styles.panel}>
            <h2>Send WhatsApp / SMS Broadcast</h2>
            <p className={styles.hint} style={{ marginBottom: "14px" }}>
              Fields marked with <span className={styles.req}>*</span> are
              required based on your selected Campaign Type.
            </p>

            <form
              className={styles.formGrid}
              onSubmit={handleSendBroadcast}
              noValidate
            >
              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  Campaign Type<span className={styles.req}>*</span>
                </label>
                <select
                  className={styles.select}
                  value={broadcast.campaignType}
                  onChange={(e) => {
                    setBroadcast({
                      ...broadcast,
                      campaignType: e.target.value,
                    });
                    setBroadcastErrors({});
                  }}
                >
                  <option value="NEW_CATEGORY_ARRIVALS">
                    New Category Arrivals (Auto-list)
                  </option>
                  <option value="COLLECTION">Collection Announcement</option>
                  <option value="DISCOUNT_SALE">Discounted Sale</option>
                </select>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  Delivery Channel<span className={styles.req}>*</span>
                </label>
                <select
                  className={styles.select}
                  value={broadcast.channel}
                  onChange={(e) =>
                    setBroadcast({ ...broadcast, channel: e.target.value })
                  }
                >
                  <option value="BOTH">WhatsApp &amp; SMS</option>
                  <option value="WHATSAPP">WhatsApp Only</option>
                  <option value="SMS">SMS Only</option>
                </select>
              </div>

              {/* Conditional Info Banner for Broadcast Mode */}
              <div className={styles.infoBox}>
                {broadcast.campaignType === "NEW_CATEGORY_ARRIVALS" && (
                  <>
                    <strong>Condition — New Category Arrivals:</strong> Requires{" "}
                    <strong>Category*</strong> and{" "}
                    <strong>Days Back* (1–90)</strong>. Automatically queries
                    products created in that timeframe, builds a price + link
                    list, and attaches the newest product&apos;s primary image
                    on WhatsApp.
                  </>
                )}
                {broadcast.campaignType === "COLLECTION" && (
                  <>
                    <strong>Condition — Collection Announcement:</strong>{" "}
                    Requires <strong>Campaign Title*</strong> and{" "}
                    <strong>Campaign Message*</strong>. Image URL and Target
                    Shop URL are optional.
                  </>
                )}
                {broadcast.campaignType === "DISCOUNT_SALE" && (
                  <>
                    <strong>Condition — Discounted Sale:</strong> Requires{" "}
                    <strong>Campaign Title*</strong>,{" "}
                    <strong>Discount %* (1–95)</strong>, and{" "}
                    <strong>Campaign Message*</strong>. Automatically prepends
                    &quot;Flat X% OFF!&quot; to customer messages.
                  </>
                )}
              </div>

              {broadcast.campaignType === "NEW_CATEGORY_ARRIVALS" ? (
                <>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>
                      Target Category<span className={styles.req}>*</span>
                    </label>
                    <select
                      className={styles.select}
                      value={broadcast.category}
                      onChange={(e) =>
                        setBroadcast({ ...broadcast, category: e.target.value })
                      }
                    >
                      <option value="SHERWANI">SHERWANI</option>
                      <option value="KURTA">KURTA</option>
                      <option value="PYJAMA">PYJAMA</option>
                      <option value="INDO_WESTERN">INDO_WESTERN</option>
                    </select>
                  </div>

                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>
                      Days Back (1–90)<span className={styles.req}>*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      required
                      className={`${styles.input} ${broadcastErrors.daysBack ? styles.inputError : ""}`}
                      value={broadcast.daysBack}
                      onChange={(e) =>
                        setBroadcast({ ...broadcast, daysBack: e.target.value })
                      }
                    />
                    {broadcastErrors.daysBack && (
                      <span className={styles.fieldError}>
                        {broadcastErrors.daysBack}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>
                      Campaign Title<span className={styles.req}>*</span>
                    </label>
                    <input
                      required
                      placeholder="e.g. Royal Wedding Collection 2026"
                      className={`${styles.input} ${broadcastErrors.title ? styles.inputError : ""}`}
                      value={broadcast.title}
                      onChange={(e) =>
                        setBroadcast({ ...broadcast, title: e.target.value })
                      }
                    />
                    {broadcastErrors.title && (
                      <span className={styles.fieldError}>
                        {broadcastErrors.title}
                      </span>
                    )}
                  </div>

                  {broadcast.campaignType === "DISCOUNT_SALE" && (
                    <div className={styles.field}>
                      <label className={styles.fieldLabel}>
                        Discount Percentage (1–95%)
                        <span className={styles.req}>*</span>
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={95}
                        required
                        className={`${styles.input} ${broadcastErrors.discountPercent ? styles.inputError : ""}`}
                        value={broadcast.discountPercent}
                        onChange={(e) =>
                          setBroadcast({
                            ...broadcast,
                            discountPercent: e.target.value,
                          })
                        }
                      />
                      {broadcastErrors.discountPercent && (
                        <span className={styles.fieldError}>
                          {broadcastErrors.discountPercent}
                        </span>
                      )}
                    </div>
                  )}

                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>
                      Image URL (Optional)
                    </label>
                    <input
                      placeholder="https://... (attached on WhatsApp)"
                      className={`${styles.input} ${broadcastErrors.imageUrl ? styles.inputError : ""}`}
                      value={broadcast.imageUrl}
                      onChange={(e) =>
                        setBroadcast({ ...broadcast, imageUrl: e.target.value })
                      }
                    />
                    {broadcastErrors.imageUrl && (
                      <span className={styles.fieldError}>
                        {broadcastErrors.imageUrl}
                      </span>
                    )}
                  </div>

                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>
                      Promo Video URL — MP4 max 16 MB (Optional)
                    </label>
                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        alignItems: "center",
                      }}
                    >
                      <input
                        placeholder="https://... (overrides image on WhatsApp)"
                        className={`${styles.input} ${broadcastErrors.videoUrl ? styles.inputError : ""}`}
                        value={broadcast.videoUrl}
                        onChange={(e) =>
                          setBroadcast({
                            ...broadcast,
                            videoUrl: e.target.value,
                          })
                        }
                      />
                      <label
                        className={styles.btnOutline}
                        style={{ cursor: "pointer", whiteSpace: "nowrap" }}
                      >
                        {uploadingBroadcastVideo
                          ? "Uploading..."
                          : "Upload MP4"}
                        <input
                          type="file"
                          accept="video/mp4,video/3gpp"
                          style={{ display: "none" }}
                          onChange={handleBroadcastVideoUpload}
                        />
                      </label>
                    </div>
                    {broadcastErrors.videoUrl && (
                      <span className={styles.fieldError}>
                        {broadcastErrors.videoUrl}
                      </span>
                    )}
                  </div>

                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>
                      Target Shop URL (Optional)
                    </label>
                    <input
                      placeholder="https://..."
                      className={`${styles.input} ${broadcastErrors.targetUrl ? styles.inputError : ""}`}
                      value={broadcast.targetUrl}
                      onChange={(e) =>
                        setBroadcast({
                          ...broadcast,
                          targetUrl: e.target.value,
                        })
                      }
                    />
                    {broadcastErrors.targetUrl && (
                      <span className={styles.fieldError}>
                        {broadcastErrors.targetUrl}
                      </span>
                    )}
                  </div>

                  <div className={`${styles.field} ${styles.full}`}>
                    <label className={styles.fieldLabel}>
                      Campaign Message<span className={styles.req}>*</span>
                    </label>
                    <textarea
                      required
                      rows={3}
                      placeholder="Write promotional message (min 5 chars)..."
                      className={`${styles.textarea} ${broadcastErrors.message ? styles.inputError : ""}`}
                      value={broadcast.message}
                      onChange={(e) =>
                        setBroadcast({ ...broadcast, message: e.target.value })
                      }
                    />
                    {broadcastErrors.message && (
                      <span className={styles.fieldError}>
                        {broadcastErrors.message}
                      </span>
                    )}
                  </div>
                </>
              )}

              {/* Target Subscriber Contact Selector */}
              <div className={styles.contactPicker}>
                <div
                  className={styles.sectionHeader}
                  style={{ marginBottom: 0 }}
                >
                  <div>
                    <strong style={{ fontSize: "13px" }}>
                      Recipients<span className={styles.req}>*</span>
                    </strong>
                    <span className={styles.hint} style={{ display: "block" }}>
                      Send to all active subscribers or select particular
                      contacts.
                    </span>
                  </div>
                  <div className={styles.msgFilters}>
                    <button
                      type="button"
                      className={`${styles.tab} ${
                        recipientMode === "ALL" ? styles.tabActive : ""
                      }`}
                      onClick={() => setRecipientMode("ALL")}
                    >
                      All Active ({subscriberCount})
                    </button>
                    <button
                      type="button"
                      className={`${styles.tab} ${
                        recipientMode === "SELECTED" ? styles.tabActive : ""
                      }`}
                      onClick={() => setRecipientMode("SELECTED")}
                    >
                      Select Contacts ({selectedSubscriberIds.length})
                    </button>
                  </div>
                </div>

                {recipientMode === "SELECTED" &&
                  (() => {
                    const activeSubs = subscribers.filter((s) => s.isActive);
                    const q = contactSearch.trim().toLowerCase();
                    const visibleSubs = activeSubs.filter(
                      (s) =>
                        !q ||
                        (s.name || "").toLowerCase().includes(q) ||
                        s.phone.toLowerCase().includes(q),
                    );

                    const toggleId = (id: string) => {
                      setSelectedSubscriberIds((prev) =>
                        prev.includes(id)
                          ? prev.filter((x) => x !== id)
                          : [...prev, id],
                      );
                    };

                    return (
                      <>
                        <div
                          className={styles.msgToolbar}
                          style={{ marginBottom: 0 }}
                        >
                          <input
                            type="search"
                            placeholder="Search contact name or phone..."
                            className={styles.input}
                            style={{ maxWidth: "260px" }}
                            value={contactSearch}
                            onChange={(e) => setContactSearch(e.target.value)}
                          />
                          <div className={styles.msgActions}>
                            <button
                              type="button"
                              className={styles.btnOutline}
                              onClick={() =>
                                setSelectedSubscriberIds(
                                  visibleSubs.map((s) => s.id),
                                )
                              }
                            >
                              Select Visible ({visibleSubs.length})
                            </button>
                            <button
                              type="button"
                              className={styles.btnOutline}
                              onClick={() => setSelectedSubscriberIds([])}
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        {visibleSubs.length === 0 ? (
                          <p className={styles.hint} style={{ margin: 0 }}>
                            No matching active subscribers found.
                          </p>
                        ) : (
                          <div className={styles.contactList}>
                            {visibleSubs.map((sub) => {
                              const checked = selectedSubscriberIds.includes(
                                sub.id,
                              );
                              return (
                                <label
                                  key={sub.id}
                                  className={styles.contactItem}
                                >
                                  <span
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "10px",
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleId(sub.id)}
                                    />
                                    <span>
                                      <strong>
                                        {sub.name || "Unnamed Subscriber"}
                                      </strong>{" "}
                                      <span className={styles.hint}>
                                        {sub.phone}
                                      </span>
                                    </span>
                                  </span>
                                  <span
                                    style={{
                                      display: "flex",
                                      gap: "6px",
                                      flexShrink: 0,
                                    }}
                                  >
                                    {sub.whatsappOptIn && (
                                      <span className={styles.badgeWhatsapp}>
                                        WA
                                      </span>
                                    )}
                                    {sub.smsOptIn && (
                                      <span className={styles.badgeSms}>
                                        SMS
                                      </span>
                                    )}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                        {broadcastErrors.recipients && (
                          <span className={styles.fieldError}>
                            {broadcastErrors.recipients}
                          </span>
                        )}
                      </>
                    );
                  })()}
              </div>

              {/* Live WhatsApp & SMS Message Preview */}
              {(() => {
                const previewTitle =
                  broadcast.campaignType === "NEW_CATEGORY_ARRIVALS"
                    ? `New ${broadcast.category.replace("_", " ")} Arrivals`
                    : broadcast.title.trim() ||
                      (broadcast.campaignType === "DISCOUNT_SALE"
                        ? `${broadcast.discountPercent || "15"}% Off Festive Sale`
                        : "Royal Dulhe Raja Collection");

                const previewBody =
                  broadcast.campaignType === "NEW_CATEGORY_ARRIVALS"
                    ? `Namaste from Royal Dulhe Raja! Explore our newest ${broadcast.category.replace("_", " ")} arrivals added in the last ${broadcast.daysBack || "7"} days with prices and direct shop links.`
                    : broadcast.message.trim() ||
                      "Your campaign message will appear here as you type...";

                const previewVideo =
                  broadcast.campaignType !== "NEW_CATEGORY_ARRIVALS" &&
                  broadcast.videoUrl.trim().startsWith("https://")
                    ? broadcast.videoUrl.trim()
                    : "";
                const previewLink = broadcast.targetUrl.trim() || previewVideo;
                const fullPreviewText = previewLink
                  ? `${previewTitle}\n\n${previewBody}\n\nShop now: ${previewLink}`
                  : `${previewTitle}\n\n${previewBody}`;
                const smsSegments = Math.max(
                  1,
                  Math.ceil(fullPreviewText.length / 160),
                );

                return (
                  <div className={styles.previewGrid}>
                    {(broadcast.channel === "WHATSAPP" ||
                      broadcast.channel === "BOTH") && (
                      <div className={styles.previewCard}>
                        <div className={styles.previewHead}>
                          <span className={styles.badgeWhatsapp}>
                            WhatsApp Preview
                          </span>
                          <span className={styles.hint}>MSG91 Template</span>
                        </div>
                        <div className={styles.waBubble}>
                          {previewVideo ? (
                            <video
                              src={previewVideo}
                              controls
                              playsInline
                              className={styles.previewVideo}
                            />
                          ) : (
                            broadcast.imageUrl.trim().startsWith("http") && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={broadcast.imageUrl.trim()}
                                alt="WhatsApp media preview"
                                className={styles.previewImg}
                              />
                            )
                          )}
                          <strong>{previewTitle}</strong>
                          {"\n"}
                          {previewBody}
                          {previewLink && (
                            <>
                              {"\n\n"}
                              <span style={{ color: "#137333" }}>
                                {previewLink}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {(broadcast.channel === "SMS" ||
                      broadcast.channel === "BOTH") && (
                      <div className={styles.previewCard}>
                        <div className={styles.previewHead}>
                          <span className={styles.badgeSms}>SMS Preview</span>
                          <span className={styles.hint}>
                            {fullPreviewText.length} chars · {smsSegments} SMS{" "}
                            {smsSegments === 1 ? "segment" : "segments"}
                          </span>
                        </div>
                        <div className={styles.smsBubble}>
                          {fullPreviewText}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <button type="submit" className={`${styles.btn} ${styles.full}`}>
                {recipientMode === "SELECTED"
                  ? `Send Message to ${selectedSubscriberIds.length} Selected Contact${selectedSubscriberIds.length === 1 ? "" : "s"}`
                  : `Send Broadcast to All Active Subscribers (${subscriberCount})`}
              </button>
            </form>
          </section>

          <section className={styles.panel}>
            <div className={styles.sectionHeader}>
              <div>
                <h2 style={{ marginBottom: "4px" }}>
                  Manage Subscribers ({subscribers.length})
                </h2>
                <span className={styles.hint}>
                  Active: {subscriberCount} · WhatsApp:{" "}
                  {
                    subscribers.filter((s) => s.isActive && s.whatsappOptIn)
                      .length
                  }{" "}
                  · SMS:{" "}
                  {subscribers.filter((s) => s.isActive && s.smsOptIn).length}
                </span>
              </div>
            </div>

            <div className={styles.msgToolbar}>
              <div className={styles.msgFilters}>
                {(
                  [
                    { key: "ALL", label: `All (${subscribers.length})` },
                    { key: "ACTIVE", label: `Active (${subscriberCount})` },
                    { key: "WHATSAPP", label: "WhatsApp" },
                    { key: "SMS", label: "SMS" },
                    {
                      key: "INACTIVE",
                      label: `Inactive (${subscribers.length - subscriberCount})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setManageSubFilter(f.key)}
                    className={`${styles.tab} ${
                      manageSubFilter === f.key ? styles.tabActive : ""
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                placeholder="Search name or phone..."
                className={styles.input}
                style={{ maxWidth: "260px" }}
                value={manageSubSearch}
                onChange={(e) => setManageSubSearch(e.target.value)}
              />
            </div>

            {(() => {
              const q = manageSubSearch.trim().toLowerCase();
              const filteredSubs = subscribers.filter((s) => {
                const matchesFilter =
                  manageSubFilter === "ALL" ||
                  (manageSubFilter === "ACTIVE" && s.isActive) ||
                  (manageSubFilter === "WHATSAPP" && s.whatsappOptIn) ||
                  (manageSubFilter === "SMS" && s.smsOptIn) ||
                  (manageSubFilter === "INACTIVE" && !s.isActive);
                const matchesSearch =
                  !q ||
                  (s.name || "").toLowerCase().includes(q) ||
                  s.phone.toLowerCase().includes(q);
                return matchesFilter && matchesSearch;
              });

              if (filteredSubs.length === 0) {
                return (
                  <p className={styles.hint}>
                    No subscribers match this filter.
                  </p>
                );
              }

              return (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Subscriber</th>
                        <th>WhatsApp</th>
                        <th>SMS</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSubs.map((sub) => {
                        const busy = busySubscriberId === sub.id;
                        return (
                          <tr key={sub.id}>
                            <td>
                              <strong>{sub.name || "Unnamed"}</strong>
                              <div className={styles.hint}>{sub.phone}</div>
                            </td>
                            <td>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleToggleSubscriberField(
                                    sub,
                                    "whatsappOptIn",
                                  )
                                }
                                className={
                                  sub.whatsappOptIn
                                    ? styles.btn
                                    : styles.btnOutline
                                }
                                style={{
                                  padding: "5px 10px",
                                  fontSize: "10px",
                                }}
                              >
                                {sub.whatsappOptIn ? "Opted In" : "Off"}
                              </button>
                            </td>
                            <td>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleToggleSubscriberField(sub, "smsOptIn")
                                }
                                className={
                                  sub.smsOptIn ? styles.btn : styles.btnOutline
                                }
                                style={{
                                  padding: "5px 10px",
                                  fontSize: "10px",
                                }}
                              >
                                {sub.smsOptIn ? "Opted In" : "Off"}
                              </button>
                            </td>
                            <td>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleToggleSubscriberField(sub, "isActive")
                                }
                                className={
                                  sub.isActive ? styles.btn : styles.btnOutline
                                }
                                style={{
                                  padding: "5px 10px",
                                  fontSize: "10px",
                                }}
                              >
                                {sub.isActive ? "Active" : "Paused"}
                              </button>
                            </td>
                            <td>
                              <button
                                type="button"
                                disabled={busy}
                                className={styles.btnDanger}
                                onClick={() => handleDeleteSubscriber(sub)}
                              >
                                {busy ? "..." : "Delete"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </section>

          <section className={styles.panel}>
            <h2>Sent SMS &amp; WhatsApp Messages</h2>
            <div className={styles.msgToolbar}>
              <div className={styles.msgFilters}>
                {(["ALL", "WHATSAPP", "SMS", "BOTH"] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setMsgChannelFilter(ch)}
                    className={`${styles.tab} ${
                      msgChannelFilter === ch ? styles.tabActive : ""
                    }`}
                  >
                    {ch === "ALL"
                      ? `All (${campaigns.length})`
                      : ch === "BOTH"
                        ? "WhatsApp & SMS"
                        : ch}
                  </button>
                ))}
              </div>
              <input
                type="search"
                placeholder="Search title or message..."
                className={styles.input}
                style={{ maxWidth: "260px" }}
                value={msgSearch}
                onChange={(e) => setMsgSearch(e.target.value)}
              />
            </div>

            {(() => {
              const q = msgSearch.trim().toLowerCase();
              const filteredCampaigns = campaigns.filter((c) => {
                const matchesChannel =
                  msgChannelFilter === "ALL" ||
                  c.channel === msgChannelFilter ||
                  (msgChannelFilter === "WHATSAPP" && c.channel === "BOTH") ||
                  (msgChannelFilter === "SMS" && c.channel === "BOTH");
                const matchesSearch =
                  !q ||
                  c.title.toLowerCase().includes(q) ||
                  (c.message || "").toLowerCase().includes(q) ||
                  c.campaignType.toLowerCase().includes(q);
                return matchesChannel && matchesSearch;
              });

              if (filteredCampaigns.length === 0) {
                return (
                  <p className={styles.hint}>
                    No sent SMS or WhatsApp messages match this filter yet.
                  </p>
                );
              }

              return (
                <div className={styles.msgList}>
                  {filteredCampaigns.map((c) => {
                    const isExpanded = expandedCampaignId === c.id;
                    const showWa =
                      c.channel === "WHATSAPP" || c.channel === "BOTH";
                    const showSms = c.channel === "SMS" || c.channel === "BOTH";
                    const badgeClass =
                      c.channel === "WHATSAPP"
                        ? styles.badgeWhatsapp
                        : c.channel === "SMS"
                          ? styles.badgeSms
                          : styles.badgeBoth;
                    const channelLabel =
                      c.channel === "BOTH" ? "WhatsApp & SMS" : c.channel;
                    const formattedDate = c.createdAt
                      ? new Date(c.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : "";

                    return (
                      <article key={c.id} className={styles.msgCard}>
                        <div className={styles.msgCardHead}>
                          <div>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                flexWrap: "wrap",
                                marginBottom: "4px",
                              }}
                            >
                              <span className={badgeClass}>{channelLabel}</span>
                              <strong style={{ fontSize: "14px" }}>
                                {c.title}
                              </strong>
                            </div>
                            <div className={styles.msgMeta}>
                              <span>{c.campaignType.replace(/_/g, " ")}</span>
                              {c.category && (
                                <span>· {c.category.replace("_", " ")}</span>
                              )}
                              {c.discountPercent ? (
                                <span>· {c.discountPercent}% OFF</span>
                              ) : null}
                              {formattedDate && <span>· {formattedDate}</span>}
                              <span>
                                ·{" "}
                                <strong style={{ color: "#1f6f43" }}>
                                  {c.sentCount} sent
                                </strong>{" "}
                                /{" "}
                                <strong
                                  style={{
                                    color:
                                      c.failedCount > 0 ? "#b42318" : "#7b665b",
                                  }}
                                >
                                  {c.failedCount} failed
                                </strong>
                              </span>
                            </div>
                          </div>

                          <div className={styles.msgActions}>
                            <button
                              type="button"
                              className={styles.btnOutline}
                              onClick={() =>
                                setExpandedCampaignId(isExpanded ? null : c.id)
                              }
                            >
                              {isExpanded ? "Hide Message" : "View Message"}
                            </button>
                            <button
                              type="button"
                              className={styles.btnOutline}
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(
                                    c.targetUrl
                                      ? `${c.title}\n\n${c.message}\n\n${c.targetUrl}`
                                      : `${c.title}\n\n${c.message}`,
                                  );
                                  toast.success("Message copied to clipboard.");
                                } catch {
                                  toast.error("Could not copy message.");
                                }
                              }}
                            >
                              Copy
                            </button>
                          </div>
                        </div>

                        {!isExpanded && c.message && (
                          <p
                            style={{
                              margin: 0,
                              fontSize: "13px",
                              color: "#4a3a31",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              display: "-webkit-box",
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: "vertical",
                            }}
                          >
                            {c.message}
                          </p>
                        )}

                        {isExpanded && (
                          <div className={styles.previewGrid}>
                            {showWa && (
                              <div className={styles.previewCard}>
                                <div className={styles.previewHead}>
                                  <span className={styles.badgeWhatsapp}>
                                    WhatsApp Message
                                  </span>
                                </div>
                                <div className={styles.waBubble}>
                                  {c.videoUrl ? (
                                    <video
                                      src={c.videoUrl}
                                      controls
                                      playsInline
                                      className={styles.previewVideo}
                                    />
                                  ) : (
                                    c.imageUrl && (
                                      /* eslint-disable-next-line @next/next/no-img-element */
                                      <img
                                        src={c.imageUrl}
                                        alt={c.title}
                                        className={styles.previewImg}
                                      />
                                    )
                                  )}
                                  <strong>{c.title}</strong>
                                  {"\n"}
                                  {c.message}
                                  {c.targetUrl && (
                                    <>
                                      {"\n\n"}
                                      <a
                                        href={c.targetUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        style={{
                                          color: "#137333",
                                          textDecoration: "underline",
                                        }}
                                      >
                                        {c.targetUrl}
                                      </a>
                                    </>
                                  )}
                                </div>
                              </div>
                            )}

                            {showSms && (
                              <div className={styles.previewCard}>
                                <div className={styles.previewHead}>
                                  <span className={styles.badgeSms}>
                                    SMS Message
                                  </span>
                                  <span className={styles.hint}>
                                    {(c.message || "").length} chars
                                  </span>
                                </div>
                                <div className={styles.smsBubble}>
                                  {c.title}
                                  {"\n\n"}
                                  {c.message}
                                  {c.targetUrl ? `\n\n${c.targetUrl}` : ""}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {isExpanded && (
                          <div className={styles.deliveryBox}>
                            <div className={styles.deliveryTitle}>
                              Subscriber Delivery Log (
                              {c.deliveries ? c.deliveries.length : 0})
                            </div>
                            {!c.deliveries || c.deliveries.length === 0 ? (
                              <p className={styles.hint} style={{ margin: 0 }}>
                                Per-subscriber delivery records are stored for
                                broadcasts sent after this update.
                              </p>
                            ) : (
                              <div className={styles.tableWrap}>
                                <table className={styles.table}>
                                  <thead>
                                    <tr>
                                      <th>Subscriber</th>
                                      <th>Channel</th>
                                      <th>Status</th>
                                      <th>Details</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {c.deliveries.map((d) => (
                                      <tr key={d.id}>
                                        <td>
                                          <strong>
                                            {d.subscriberName || "Subscriber"}
                                          </strong>
                                          <div className={styles.hint}>
                                            {d.subscriberPhone}
                                          </div>
                                        </td>
                                        <td>
                                          <span
                                            className={
                                              d.channel === "WHATSAPP"
                                                ? styles.badgeWhatsapp
                                                : styles.badgeSms
                                            }
                                          >
                                            {d.channel}
                                          </span>
                                        </td>
                                        <td>
                                          <span
                                            className={
                                              d.status === "FAILED"
                                                ? styles.badgeFailed
                                                : styles.badgeSent
                                            }
                                          >
                                            {d.status}
                                          </span>
                                        </td>
                                        <td>
                                          {d.status !== "FAILED" ? (
                                            <span className={styles.hint}>
                                              {d.status === "READ"
                                                ? "Read by subscriber"
                                                : d.status === "DELIVERED"
                                                  ? "Delivered on WhatsApp"
                                                  : "Submitted to MSG91"}
                                            </span>
                                          ) : (
                                            <div className={styles.errorNote}>
                                              {d.errorReason || "Send failed"}
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              );
            })()}
          </section>

          <section className={styles.panel}>
            <div className={styles.sectionHeader}>
              <div>
                <h2 style={{ marginBottom: "4px" }}>
                  Messages Received by Subscribers
                </h2>
                <p className={styles.hint} style={{ margin: 0 }}>
                  Live WhatsApp &amp; SMS delivery status synced from MSG91 logs
                  and webhook reports.
                </p>
              </div>
              <button
                type="button"
                className={styles.btnOutline}
                disabled={syncingMsg91Logs}
                onClick={handleSyncMsg91Logs}
              >
                {syncingMsg91Logs ? "Syncing MSG91..." : "Sync MSG91 Logs"}
              </button>
            </div>

            <div className={styles.msgToolbar}>
              <div className={styles.msgFilters}>
                {(["ALL", "WHATSAPP", "SMS"] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setSubMsgChannel(ch)}
                    className={`${styles.tab} ${
                      subMsgChannel === ch ? styles.tabActive : ""
                    }`}
                  >
                    {ch}
                  </button>
                ))}
                {(["ALL", "SENT", "DELIVERED", "READ", "FAILED"] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSubMsgStatus(st)}
                      className={`${styles.tab} ${
                        subMsgStatus === st ? styles.tabActive : ""
                      }`}
                    >
                      {st === "ALL" ? "All Status" : st}
                    </button>
                  ),
                )}
              </div>
              <input
                type="search"
                placeholder="Search subscriber name, phone, or message..."
                className={styles.input}
                style={{ maxWidth: "280px" }}
                value={subMsgSearch}
                onChange={(e) => setSubMsgSearch(e.target.value)}
              />
            </div>

            {(() => {
              const allDeliveries = campaigns.flatMap((c) =>
                (c.deliveries || []).map((d) => ({
                  ...d,
                  campaignTitle: c.title,
                })),
              );

              const q = subMsgSearch.trim().toLowerCase();
              const filteredDeliveries = allDeliveries.filter((d) => {
                const matchCh =
                  subMsgChannel === "ALL" || d.channel === subMsgChannel;
                const matchSt =
                  subMsgStatus === "ALL" || d.status === subMsgStatus;
                const matchQ =
                  !q ||
                  (d.subscriberName || "").toLowerCase().includes(q) ||
                  d.subscriberPhone.toLowerCase().includes(q) ||
                  d.campaignTitle.toLowerCase().includes(q) ||
                  d.messageText.toLowerCase().includes(q);
                return matchCh && matchSt && matchQ;
              });

              if (filteredDeliveries.length === 0) {
                return (
                  <p className={styles.hint}>
                    {allDeliveries.length === 0
                      ? "No per-subscriber delivery logs yet. Send a new broadcast to see every message received by each subscriber here."
                      : "No subscriber messages match your current filter."}
                  </p>
                );
              }

              return (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Subscriber</th>
                        <th>Channel &amp; Status</th>
                        <th>Message Received</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDeliveries.map((d) => (
                        <tr key={d.id}>
                          <td>
                            <strong>{d.subscriberName || "Subscriber"}</strong>
                            <div className={styles.hint}>
                              {d.subscriberPhone}
                            </div>
                          </td>
                          <td>
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: "6px",
                                alignItems: "flex-start",
                              }}
                            >
                              <span
                                className={
                                  d.channel === "WHATSAPP"
                                    ? styles.badgeWhatsapp
                                    : styles.badgeSms
                                }
                              >
                                {d.channel}
                              </span>
                              <span
                                className={
                                  d.status === "FAILED"
                                    ? styles.badgeFailed
                                    : styles.badgeSent
                                }
                              >
                                {d.status}
                              </span>
                            </div>
                          </td>
                          <td style={{ maxWidth: "420px" }}>
                            <div
                              className={
                                d.channel === "WHATSAPP"
                                  ? styles.waBubble
                                  : styles.smsBubble
                              }
                            >
                              {d.messageText}
                            </div>
                            {d.errorReason && (
                              <div className={styles.errorNote}>
                                Error: {d.errorReason}
                              </div>
                            )}
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            {new Date(d.createdAt).toLocaleString("en-IN", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </section>
        </>
      )}

      {tab === "csv" && (
        <>
          <section className={styles.panel}>
            <h2>Export Database Tables (CSV)</h2>
            <div className={styles.csvGrid}>
              {EXPORT_TABLES.map((tbl) => (
                <a
                  key={tbl}
                  href={`/api/export/${tbl}`}
                  onClick={() => toast.info(`Downloading ${tbl}.csv...`)}
                  className={styles.btnOutline}
                  download
                >
                  Download {tbl}.csv
                </a>
              ))}
            </div>
          </section>

          <section className={styles.panel}>
            <h2>Bulk Import CSV</h2>
            <form
              className={styles.formGrid}
              onSubmit={handleCsvImport}
              noValidate
            >
              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  Target Table<span className={styles.req}>*</span>
                </label>
                <select
                  className={styles.select}
                  value={importTable}
                  onChange={(e) => setImportTable(e.target.value)}
                >
                  <option value="products">products</option>
                  <option value="variants">variants</option>
                  <option value="images">images</option>
                  <option value="subscribers">subscribers</option>
                  <option value="tailoring">tailoring</option>
                </select>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  CSV File<span className={styles.req}>*</span>
                </label>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  required
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                />
              </div>

              <div className={styles.infoBox}>
                <strong>
                  Required CSV Headers for &ldquo;{importTable}&rdquo;:
                </strong>{" "}
                {CSV_REQUIRED_HEADERS[importTable]}
              </div>

              <label
                className={styles.full}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  fontSize: "13px",
                }}
              >
                <input
                  type="checkbox"
                  checked={syncDelete}
                  onChange={(e) => setSyncDelete(e.target.checked)}
                />
                Delete database records that were removed from this exported CSV
              </label>

              <button type="submit" className={`${styles.btn} ${styles.full}`}>
                Upload &amp; Import CSV
              </button>
            </form>
            {importResult && <p className={styles.statusMsg}>{importResult}</p>}
          </section>
        </>
      )}
    </main>
  );
}
