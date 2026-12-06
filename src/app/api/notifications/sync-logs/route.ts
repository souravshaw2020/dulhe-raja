import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/auth";
import {
  mapMsg91Status,
  normalizePhone,
  recalculateCampaignCounts,
} from "@/lib/notifications";

interface Msg91LogEntry {
  request_id?: string;
  requestId?: string;
  customer_number?: string;
  customerNumber?: string;
  telNum?: string;
  mobile?: string;
  to?: string;
  status?: string;
  eventName?: string;
  delivery_status?: string;
  reason?: string;
  failure_reason?: string;
  failureReason?: string;
  error?: string;
  direction?: string | number;
}

function extractLogsArray(payload: unknown): Msg91LogEntry[] {
  if (Array.isArray(payload)) return payload as Msg91LogEntry[];
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;
  for (const key of ["data", "logs", "rows", "results"]) {
    const candidate = obj[key];
    if (Array.isArray(candidate)) return candidate as Msg91LogEntry[];
    if (candidate && typeof candidate === "object") {
      const nested = candidate as Record<string, unknown>;
      for (const nKey of ["data", "logs", "rows", "results"]) {
        if (Array.isArray(nested[nKey])) return nested[nKey] as Msg91LogEntry[];
      }
    }
  }
  return [];
}

// POST /api/notifications/sync-logs (Admin only)
export async function POST() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  if (!authkey) {
    return NextResponse.json(
      { error: "Missing MSG91_AUTH_KEY in environment." },
      { status: 400 },
    );
  }

  // MSG91 report logs enforce a max 3-day date window (YYYY-MM-DD)
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 2);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  const baseUrl =
    process.env.MSG91_WHATSAPP_LOGS_URL?.trim() ||
    "https://control.msg91.com/api/v5/report/logs/wa";
  const sep = baseUrl.includes("?") ? "&" : "?";
  const url = `${baseUrl}${sep}startDate=${encodeURIComponent(fmt(start))}&endDate=${encodeURIComponent(fmt(end))}`;

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        accept: "application/json",
        authkey,
      },
      cache: "no-store",
    });

    const rawText = await res.text();
    if (!res.ok) {
      return NextResponse.json(
        {
          error: `MSG91 Logs API returned HTTP ${res.status}: ${rawText.slice(0, 220)}`,
        },
        { status: 502 },
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: `MSG91 Logs API returned non-JSON: ${rawText.slice(0, 160)}` },
        { status: 502 },
      );
    }

    if (typeof parsed?.error === "string" && parsed.error) {
      return NextResponse.json(
        { error: `MSG91 Logs API error: ${parsed.error}` },
        { status: 502 },
      );
    }
    if (parsed?.hasError === true) {
      const msg =
        typeof parsed.errors === "string"
          ? parsed.errors
          : JSON.stringify(parsed.errors ?? parsed.message ?? "Unknown error");
      return NextResponse.json(
        { error: `MSG91 Logs API error: ${msg.slice(0, 220)}` },
        { status: 502 },
      );
    }

    const entries = extractLogsArray(parsed);
    let updated = 0;
    const touchedCampaigns = new Set<string>();

    for (const entry of entries) {
      if (
        entry.direction === 0 ||
        entry.direction === "0" ||
        entry.direction === "inbound"
      ) {
        continue;
      }

      const mapped = mapMsg91Status(
        entry.status ?? entry.eventName ?? entry.delivery_status,
      );
      if (!mapped) continue;

      const reqId = (entry.request_id || entry.requestId || "").trim();
      const rawPhone = (
        entry.customer_number ||
        entry.customerNumber ||
        entry.telNum ||
        entry.mobile ||
        entry.to ||
        ""
      ).trim();
      const phone = rawPhone ? normalizePhone(rawPhone) : "";
      const reason =
        (
          entry.reason ||
          entry.failure_reason ||
          entry.failureReason ||
          entry.error ||
          ""
        ).trim() || null;

      let target = reqId
        ? await prisma.notificationDelivery.findFirst({
            where: {
              providerRequestId: reqId,
              ...(phone ? { subscriberPhone: phone } : {}),
            },
            orderBy: { createdAt: "desc" },
          })
        : null;

      if (!target && phone) {
        target = await prisma.notificationDelivery.findFirst({
          where: {
            channel: "WHATSAPP",
            subscriberPhone: phone,
          },
          orderBy: { createdAt: "desc" },
        });
      }

      if (!target) continue;

      if (
        target.status !== mapped ||
        (mapped === "FAILED" && reason && target.errorReason !== reason)
      ) {
        await prisma.notificationDelivery.update({
          where: { id: target.id },
          data: {
            status: mapped,
            errorReason:
              mapped === "FAILED" ? reason || "Failed on WhatsApp" : null,
            ...(reqId && !target.providerRequestId
              ? { providerRequestId: reqId }
              : {}),
          },
        });
        touchedCampaigns.add(target.campaignId);
        updated++;
      }
    }

    for (const cid of touchedCampaigns) {
      await recalculateCampaignCounts(cid);
    }

    return NextResponse.json({
      fetched: entries.length,
      updated,
      campaignsRecalculated: touchedCampaigns.size,
    });
  } catch (error) {
    console.error("Sync MSG91 logs error:", error);
    return NextResponse.json(
      { error: "Network error syncing MSG91 WhatsApp logs." },
      { status: 500 },
    );
  }
}
