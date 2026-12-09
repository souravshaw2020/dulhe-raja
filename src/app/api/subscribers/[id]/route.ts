import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/auth";
import { isValidPhone, normalizePhone } from "@/lib/notifications";
import { z } from "zod";

const updateSubscriberSchema = z.object({
  name: z.string().trim().max(120).optional().nullable(),
  phone: z
    .string()
    .refine(isValidPhone, "Valid phone number (10–15 digits) is required")
    .optional(),
  whatsappOptIn: z.boolean().optional(),
  smsOptIn: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

// PATCH /api/subscribers/[id] (Admin only)
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const parsed = updateSubscriberSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid subscriber update", details: parsed.error.format() },
        { status: 400 },
      );
    }

    const data: Prisma.CustomerSubscriberUpdateInput = {};
    if (parsed.data.name !== undefined) {
      data.name = parsed.data.name || null;
    }
    if (parsed.data.phone !== undefined) {
      data.phone = normalizePhone(parsed.data.phone);
    }
    if (parsed.data.whatsappOptIn !== undefined) {
      data.whatsappOptIn = parsed.data.whatsappOptIn;
    }
    if (parsed.data.smsOptIn !== undefined) {
      data.smsOptIn = parsed.data.smsOptIn;
    }
    if (parsed.data.isActive !== undefined) {
      data.isActive = parsed.data.isActive;
    }

    const updated = await prisma.customerSubscriber.update({
      where: { id },
      data,
    });

    return NextResponse.json(updated);
  } catch (error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json(
          { error: "Subscriber not found" },
          { status: 404 },
        );
      }
      if (error.code === "P2002") {
        return NextResponse.json(
          { error: "Another subscriber already uses that phone number" },
          { status: 409 },
        );
      }
    }
    console.error("Error updating subscriber:", error);
    return NextResponse.json(
      { error: "Failed to update subscriber" },
      { status: 500 },
    );
  }
}

// DELETE /api/subscribers/[id] (Admin only — permanent delete)
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;
    await prisma.customerSubscriber.delete({
      where: { id },
    });

    return NextResponse.json({ message: "Subscriber deleted successfully" });
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { error: "Subscriber not found" },
        { status: 404 },
      );
    }
    console.error("Error deleting subscriber:", error);
    return NextResponse.json(
      { error: "Failed to delete subscriber" },
      { status: 500 },
    );
  }
}
