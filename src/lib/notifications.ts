import { prisma } from "@/lib/prisma";
import { CampaignType, Category, NotificationChannel } from "@prisma/client";

export interface BroadcastParams {
  campaignType: CampaignType;
  channel?: NotificationChannel;
  category?: Category;
  daysBack?: number;
  discountPercent?: number;
  productIds?: string[];
  title?: string;
  message?: string;
  imageUrl?: string;
  targetUrl?: string;
}

export function normalizePhone(phone: string): string {
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");

  if (hasPlus) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) {
    return `+91${digits.slice(1)}`;
  }
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return `+${digits}`;
}

export function isValidPhone(phone: string): boolean {
  const digits = normalizePhone(phone).replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

// MSG91 expects international format without '+' (e.g., 919876543210)
function toMsg91Number(phone: string): string {
  return normalizePhone(phone).replace(/^\+/, "");
}

function isReachableMediaUrl(url?: string): url is string {
  if (!url) return false;
  return (
    url.startsWith("https://") &&
    !url.includes("example-s3-bucket.com") &&
    !url.includes("localhost")
  );
}

function sanitizeVar(text: string, maxLen = 240): string {
  return text
    .replace(/[\r\n\t]+/g, " | ")
    .replace(/ {4,}/g, " ")
    .trim()
    .slice(0, maxLen);
}

async function sendMsg91WhatsAppBulk(params: {
  recipients: string[];
  title: string;
  details: string;
  url: string;
  imageUrl?: string;
}): Promise<boolean> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const integratedNumber = process.env.MSG91_WHATSAPP_NUMBER?.trim().replace(
    /^\+/,
    "",
  );
  const templateName = process.env.MSG91_WHATSAPP_TEMPLATE_NAME?.trim();
  const languageCode = process.env.MSG91_WHATSAPP_LANGUAGE?.trim() || "en";
  const fallbackImage = process.env.MSG91_WHATSAPP_DEFAULT_IMAGE_URL?.trim();

  if (!authkey || !integratedNumber || !templateName) {
    console.error("Missing MSG91 WhatsApp config in environment variables");
    return false;
  }

  const headerImage = isReachableMediaUrl(params.imageUrl)
    ? params.imageUrl
    : isReachableMediaUrl(fallbackImage)
      ? fallbackImage
      : undefined;

  const components: Record<string, { type: string; value: string }> = {
    ...(headerImage ? { header_1: { type: "image", value: headerImage } } : {}),
    body_1: { type: "text", value: sanitizeVar(params.title, 100) },
    body_2: { type: "text", value: sanitizeVar(params.details, 240) },
    body_3: { type: "text", value: params.url },
  };

  const response = await fetch(
    "https://control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
    {
      method: "POST",
      headers: {
        accept: "application/json",
        authkey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        integrated_number: integratedNumber,
        content_type: "template",
        payload: {
          type: "template",
          template: {
            name: templateName,
            language: {
              code: languageCode,
              policy: "deterministic",
            },
            to_and_components: [
              {
                to: params.recipients.map(toMsg91Number),
                components,
              },
            ],
          },
        },
      }),
    },
  );

  if (!response.ok) {
    const errText = await response.text();
    console.error("MSG91 WhatsApp bulk failed:", errText);
    return false;
  }

  return true;
}

async function sendMsg91SmsBulk(params: {
  recipients: string[];
  title: string;
  details: string;
  url: string;
}): Promise<boolean> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const templateId = process.env.MSG91_SMS_TEMPLATE_ID?.trim();

  if (!authkey || !templateId) {
    console.error("Missing MSG91 SMS config in environment variables");
    return false;
  }

  const var1 = sanitizeVar(params.title, 60);
  const var2 = sanitizeVar(params.details, 140);
  const var3 = params.url;

  const response = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: {
      accept: "application/json",
      authkey,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      template_id: templateId,
      short_url: "1",
      realTimeResponse: "1",
      recipients: params.recipients.map((phone) => ({
        mobiles: toMsg91Number(phone),
        VAR1: var1,
        VAR2: var2,
        VAR3: var3,
      })),
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error("MSG91 SMS bulk failed:", errText);
    return false;
  }

  return true;
}

export async function broadcastToCustomers(params: BroadcastParams) {
  const {
    campaignType,
    channel = "BOTH",
    category,
    daysBack = 7,
    discountPercent,
    productIds,
  } = params;

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  let title = params.title ?? "";
  let message = params.message ?? "";
  let imageUrl = params.imageUrl;
  let targetUrl = params.targetUrl;

  if (campaignType === "NEW_CATEGORY_ARRIVALS") {
    if (!category) {
      throw new Error("Category is required for NEW_CATEGORY_ARRIVALS");
    }

    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - daysBack);

    const recentProducts = await prisma.product.findMany({
      where: { category, createdAt: { gte: sinceDate } },
      include: { images: { orderBy: { isPrimary: "desc" }, take: 1 } },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    if (recentProducts.length === 0) {
      return null;
    }

    const readableCategory = category.replace("_", " ");
    title =
      params.title ||
      `New ${readableCategory} Arrivals (${recentProducts.length} Styles)`;

    const itemLines = recentProducts.map(
      (p) => `${p.name} - Rs.${Number(p.basePrice)}`,
    );

    message =
      params.message ||
      `Explore our latest ${readableCategory.toLowerCase()} arrivals: ${itemLines.join(", ")}`;

    imageUrl = imageUrl || recentProducts[0]?.images[0]?.s3Url;
    targetUrl = targetUrl || `${appUrl}/products?category=${category}`;
  } else if (productIds && productIds.length > 0) {
    const featuredProducts = await prisma.product.findMany({
      where: { id: { in: productIds } },
      include: { images: { orderBy: { isPrimary: "desc" }, take: 1 } },
      take: 5,
    });

    if (featuredProducts.length > 0) {
      const featuredLines = featuredProducts.map(
        (p) => `${p.name} - Rs.${Number(p.basePrice)}`,
      );
      message = `${message} | Featured: ${featuredLines.join(", ")}`;
      imageUrl = imageUrl || featuredProducts[0]?.images[0]?.s3Url;
    }
  }

  const appliedDiscount =
    campaignType === "DISCOUNT_SALE" ? discountPercent : undefined;
  const details = appliedDiscount
    ? `Flat ${appliedDiscount}% OFF! ${message}`
    : message;
  const resolvedUrl = targetUrl || appUrl;

  const subscribers = await prisma.customerSubscriber.findMany({
    where: { isActive: true },
  });

  const whatsappPhones = subscribers
    .filter((s) => s.whatsappOptIn)
    .map((s) => s.phone);
  const smsPhones = subscribers.filter((s) => s.smsOptIn).map((s) => s.phone);

  let sentCount = 0;
  let failedCount = 0;
  const CHUNK_SIZE = 100;

  if (channel === "WHATSAPP" || channel === "BOTH") {
    for (let i = 0; i < whatsappPhones.length; i += CHUNK_SIZE) {
      const chunk = whatsappPhones.slice(i, i + CHUNK_SIZE);
      const ok = await sendMsg91WhatsAppBulk({
        recipients: chunk,
        title,
        details,
        url: resolvedUrl,
        imageUrl,
      });
      if (ok) sentCount += chunk.length;
      else failedCount += chunk.length;
    }
  }

  if (channel === "SMS" || channel === "BOTH") {
    for (let i = 0; i < smsPhones.length; i += CHUNK_SIZE) {
      const chunk = smsPhones.slice(i, i + CHUNK_SIZE);
      const ok = await sendMsg91SmsBulk({
        recipients: chunk,
        title,
        details,
        url: resolvedUrl,
      });
      if (ok) sentCount += chunk.length;
      else failedCount += chunk.length;
    }
  }

  return prisma.notificationCampaign.create({
    data: {
      campaignType,
      category,
      discountPercent: appliedDiscount,
      title,
      message,
      imageUrl,
      targetUrl: resolvedUrl,
      channel,
      sentCount,
      failedCount,
    },
  });
}
