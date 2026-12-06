import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  mapMsg91Status,
  normalizePhone,
  recalculateCampaignCounts,
} from "@/lib/notifications";

interface Msg91WebhookEvent {
  requestId?: string;
  request_id?: string;
  customerNumber?: string;
  customer_number?: string;
  eventName?: string;
  status?: string;
  reason?: string;
  failureReason?: string;
  direction?: string | number;
}

async function processEvent(evt: Msg91WebhookEvent): Promise<boolean> {
  // Ignore inbound customer messages (direction 0 or "inbound")
  if (
    evt.direction === 0 ||
    evt.direction === "0" ||
    evt.direction === "inbound"
  ) {
    return false;
  }

  const mappedStatus = mapMsg91Status(evt.eventName ?? evt.status);
  if (!mappedStatus) return false;

  const reqId = (evt.requestId || evt.request_id || "").trim();
  const rawPhone = (evt.customerNumber || evt.customer_number || "").trim();
  const normalizedPhone = rawPhone ? normalizePhone(rawPhone) : "";
  const reason = (evt.reason || evt.failureReason || "").trim() || null;

  let target = reqId
    ? await prisma.notificationDelivery.findFirst({
        where: {
          providerRequestId: reqId,
          ...(normalizedPhone ? { subscriberPhone: normalizedPhone } : {}),
        },
        orderBy: { createdAt: "desc" },
      })
    : null;

  if (!target && normalizedPhone) {
    target = await prisma.notificationDelivery.findFirst({
      where: {
        channel: "WHATSAPP",
        subscriberPhone: normalizedPhone,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  if (!target) return false;

  await prisma.notificationDelivery.update({
    where: { id: target.id },
    data: {
      status: mappedStatus,
      errorReason:
        mappedStatus === "FAILED" ? reason || "Failed on WhatsApp" : null,
      ...(reqId && !target.providerRequestId
        ? { providerRequestId: reqId }
        : {}),
    },
  });

  await recalculateCampaignCounts(target.campaignId);
  return true;
}

// POST /api/webhooks/msg91/whatsapp
// Always returns 200 so MSG91 does not pause the webhook on transient payloads.
export async function POST(request: Request) {
  const configuredSecret = process.env.MSG91_WEBHOOK_SECRET?.trim();
  if (configuredSecret) {
    const { searchParams } = new URL(request.url);
    const provided =
      searchParams.get("secret") ||
      request.headers.get("x-webhook-secret") ||
      "";
    if (provided !== configuredSecret) {
      return NextResponse.json(
        { error: "Invalid webhook secret" },
        { status: 401 },
      );
    }
  }

  try {
    const body = (await request.json()) as unknown;
    const events: Msg91WebhookEvent[] = Array.isArray(body)
      ? (body as Msg91WebhookEvent[])
      : body && typeof body === "object"
        ? [body as Msg91WebhookEvent]
        : [];

    let updated = 0;
    for (const evt of events) {
      if (await processEvent(evt)) updated++;
    }

    return NextResponse.json({ ok: true, updated });
  } catch (error) {
    console.error("MSG91 WhatsApp webhook error:", error);
    return NextResponse.json({ ok: false });
  }
}
