import { prisma } from "@/lib/prisma";
import { formatCategory } from "@/lib/categories";
import {
  CampaignType,
  Category,
  DeliveryStatus,
  NotificationChannel,
} from "@prisma/client";

export interface BroadcastParams {
  campaignType: CampaignType;
  channel?: NotificationChannel;
  category?: Category;
  daysBack?: number;
  discountPercent?: number;
  productIds?: string[];
  subscriberIds?: string[];
  title?: string;
  message?: string;
  imageUrl?: string;
  videoUrl?: string;
  targetUrl?: string;
}

interface BulkSendResult {
  ok: boolean;
  error?: string;
  requestId?: string;
}

function parseMsg91JsonResponse(
  status: number,
  rawText: string,
): BulkSendResult {
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    parsed = null;
  }

  const requestId =
    (typeof parsed?.request_id === "string" && parsed.request_id) ||
    (typeof parsed?.requestId === "string" && parsed.requestId) ||
    (typeof parsed?.message === "string" &&
    parsed.type === "success" &&
    /^[a-f0-9-]{8,}$/i.test(parsed.message)
      ? parsed.message
      : undefined);

  const hasLogicalError =
    status < 200 ||
    status >= 300 ||
    parsed?.hasError === true ||
    parsed?.status === "fail" ||
    parsed?.status === "error" ||
    parsed?.type === "error";

  if (hasLogicalError) {
    const serializedErrors =
      typeof parsed?.errors === "string"
        ? parsed.errors
        : parsed?.errors
          ? JSON.stringify(parsed.errors)
          : "";
    const errDetail: string =
      serializedErrors ||
      (typeof parsed?.message === "string" ? parsed.message : "") ||
      rawText ||
      `HTTP ${status}`;
    return { ok: false, error: errDetail.slice(0, 300), requestId };
  }

  return { ok: true, requestId };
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
  videoUrl?: string;
}): Promise<BulkSendResult> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const integratedNumber = process.env.MSG91_WHATSAPP_NUMBER?.trim().replace(
    /^\+/,
    "",
  );
  const hasVideo = isReachableMediaUrl(params.videoUrl);
  const templateName = hasVideo
    ? process.env.MSG91_WHATSAPP_VIDEO_TEMPLATE_NAME?.trim() ||
      process.env.MSG91_WHATSAPP_TEMPLATE_NAME?.trim()
    : process.env.MSG91_WHATSAPP_TEMPLATE_NAME?.trim();
  const languageCode = process.env.MSG91_WHATSAPP_LANGUAGE?.trim() || "en";
  const namespace = process.env.MSG91_WHATSAPP_NAMESPACE?.trim();
  const fallbackImage = process.env.MSG91_WHATSAPP_DEFAULT_IMAGE_URL?.trim();
  const bodyParamNames = (process.env.MSG91_WHATSAPP_BODY_PARAM_NAMES || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!authkey || !integratedNumber || !templateName) {
    const err = hasVideo
      ? "Missing MSG91_WHATSAPP_VIDEO_TEMPLATE_NAME or MSG91 WhatsApp config in environment variables"
      : "Missing MSG91 WhatsApp config in environment variables";
    console.error(err);
    return { ok: false, error: err };
  }

  if (hasVideo && !process.env.MSG91_WHATSAPP_VIDEO_TEMPLATE_NAME?.trim()) {
    const err =
      "Missing MSG91_WHATSAPP_VIDEO_TEMPLATE_NAME for WhatsApp video header template";
    console.error(err);
    return { ok: false, error: err };
  }

  const headerImage =
    !hasVideo && isReachableMediaUrl(params.imageUrl)
      ? params.imageUrl
      : !hasVideo && isReachableMediaUrl(fallbackImage)
        ? fallbackImage
        : undefined;

  const makeTextComp = (value: string, idx: number) => ({
    type: "text",
    value,
    ...(bodyParamNames[idx] ? { parameter_name: bodyParamNames[idx] } : {}),
  });

  const components: Record<
    string,
    { type: string; value: string; parameter_name?: string }
  > = {
    ...(hasVideo
      ? { header_1: { type: "video", value: params.videoUrl! } }
      : headerImage
        ? { header_1: { type: "image", value: headerImage } }
        : {}),
    body_1: makeTextComp(sanitizeVar(params.title, 100), 0),
    body_2: makeTextComp(sanitizeVar(params.details, 240), 1),
    body_3: makeTextComp(params.url, 2),
  };

  try {
    const response = await fetch(
      "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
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
            messaging_product: "whatsapp",
            type: "template",
            template: {
              name: templateName,
              language: {
                code: languageCode,
                policy: "deterministic",
              },
              ...(namespace ? { namespace } : {}),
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

    const rawText = await response.text();
    const parsed = parseMsg91JsonResponse(response.status, rawText);
    if (!parsed.ok) {
      console.error("MSG91 WhatsApp bulk failed:", parsed.error);
    }
    return parsed;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Network error";
    console.error("MSG91 WhatsApp network error:", msg);
    return { ok: false, error: msg };
  }
}

async function sendMsg91SmsBulk(params: {
  recipients: string[];
  title: string;
  details: string;
  url: string;
}): Promise<BulkSendResult> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const templateId = process.env.MSG91_SMS_TEMPLATE_ID?.trim();

  if (!authkey || !templateId) {
    const err = "Missing MSG91 SMS config in environment variables";
    console.error(err);
    return { ok: false, error: err };
  }

  const var1 = sanitizeVar(params.title, 60);
  const var2 = sanitizeVar(params.details, 140);
  const var3 = params.url;

  try {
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

    const rawText = await response.text();
    const parsed = parseMsg91JsonResponse(response.status, rawText);
    if (!parsed.ok) {
      console.error("MSG91 SMS bulk failed:", parsed.error);
    }
    return parsed;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Network error";
    console.error("MSG91 SMS network error:", msg);
    return { ok: false, error: msg };
  }
}

export async function broadcastToCustomers(params: BroadcastParams) {
  const {
    campaignType,
    channel = "BOTH",
    category,
    daysBack = 7,
    discountPercent,
    productIds,
    subscriberIds,
  } = params;

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  let title = params.title ?? "";
  let message = params.message ?? "";
  let imageUrl = params.imageUrl;
  const videoUrl = params.videoUrl;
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

    const readableCategory = formatCategory(category);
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
  const resolvedUrl = targetUrl || videoUrl || appUrl;
  const renderedMessage = `${title}\n\n${details}\n\n${resolvedUrl}`;

  const subscribers = await prisma.customerSubscriber.findMany({
    where: {
      isActive: true,
      ...(subscriberIds && subscriberIds.length > 0
        ? { id: { in: subscriberIds } }
        : {}),
    },
  });

  const whatsappSubs = subscribers.filter((s) => s.whatsappOptIn);
  const smsSubs = subscribers.filter((s) => s.smsOptIn);

  let sentCount = 0;
  let failedCount = 0;
  const CHUNK_SIZE = 100;

  const deliveryRecords: {
    subscriberId: string;
    subscriberName: string | null;
    subscriberPhone: string;
    channel: NotificationChannel;
    status: DeliveryStatus;
    messageText: string;
    errorReason: string | null;
    providerRequestId: string | null;
  }[] = [];

  if (channel === "WHATSAPP" || channel === "BOTH") {
    for (let i = 0; i < whatsappSubs.length; i += CHUNK_SIZE) {
      const chunk = whatsappSubs.slice(i, i + CHUNK_SIZE);
      const res = await sendMsg91WhatsAppBulk({
        recipients: chunk.map((s) => s.phone),
        title,
        details,
        url: resolvedUrl,
        imageUrl,
        videoUrl,
      });
      if (res.ok) sentCount += chunk.length;
      else failedCount += chunk.length;

      for (const sub of chunk) {
        deliveryRecords.push({
          subscriberId: sub.id,
          subscriberName: sub.name,
          subscriberPhone: sub.phone,
          channel: "WHATSAPP",
          status: res.ok ? "SENT" : "FAILED",
          messageText: renderedMessage,
          errorReason: res.ok ? null : res.error || "WhatsApp send failed",
          providerRequestId: res.requestId ?? null,
        });
      }
    }
  }

  if (channel === "SMS" || channel === "BOTH") {
    for (let i = 0; i < smsSubs.length; i += CHUNK_SIZE) {
      const chunk = smsSubs.slice(i, i + CHUNK_SIZE);
      const res = await sendMsg91SmsBulk({
        recipients: chunk.map((s) => s.phone),
        title,
        details,
        url: resolvedUrl,
      });
      if (res.ok) sentCount += chunk.length;
      else failedCount += chunk.length;

      for (const sub of chunk) {
        deliveryRecords.push({
          subscriberId: sub.id,
          subscriberName: sub.name,
          subscriberPhone: sub.phone,
          channel: "SMS",
          status: res.ok ? "SENT" : "FAILED",
          messageText: renderedMessage,
          errorReason: res.ok ? null : res.error || "SMS send failed",
          providerRequestId: res.requestId ?? null,
        });
      }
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
      videoUrl,
      targetUrl: resolvedUrl,
      channel,
      sentCount,
      failedCount,
      ...(deliveryRecords.length > 0
        ? {
            deliveries: {
              create: deliveryRecords,
            },
          }
        : {}),
    },
    include: {
      deliveries: {
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

export function mapMsg91Status(rawStatus: unknown): DeliveryStatus | null {
  if (typeof rawStatus !== "string") return null;
  const s = rawStatus.trim().toLowerCase();
  if (
    s === "failed" ||
    s === "fail" ||
    s === "rejected" ||
    s === "undelivered" ||
    s === "error"
  ) {
    return "FAILED";
  }
  if (s === "read" || s === "seen") return "READ";
  if (s === "delivered") return "DELIVERED";
  if (s === "sent" || s === "submitted" || s === "queued" || s === "accepted") {
    return "SENT";
  }
  return null;
}

export async function recalculateCampaignCounts(campaignId: string) {
  const deliveries = await prisma.notificationDelivery.findMany({
    where: { campaignId },
    select: { status: true },
  });
  const failedCount = deliveries.filter((d) => d.status === "FAILED").length;
  const sentCount = deliveries.length - failedCount;
  await prisma.notificationCampaign.update({
    where: { id: campaignId },
    data: { sentCount, failedCount },
  });
}
