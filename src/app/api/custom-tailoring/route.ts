import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/auth";
import { z } from "zod";

const tailoringSchema = z.object({
  productId: z.string().min(1).optional(),
  customerName: z.string().min(2, "Name is required"),
  customerPhone: z.string().min(10, "Valid phone number required"),
  customerEmail: z.string().email().optional(),
  // UPPER slip
  kurtaLength: z.number().positive().optional(),
  chest: z.number().positive("Chest (C) measurement required"),
  belly: z.number().positive().optional(),
  upperHip: z.number().positive().optional(),
  shoulderWidth: z.number().positive("Shoulder (S) measurement required"),
  armLength: z.number().positive("Arm (A) measurement required"),
  neck: z.number().positive().optional(),
  crossBack: z.number().positive().optional(),
  // LOWER slip
  pyjamaLength: z.number().positive().optional(),
  waist: z.number().positive("Waist (W) measurement required"),
  af: z.number().positive().optional(),
  hf: z.number().positive().optional(),
  hip: z.number().positive().optional(),
  thigh: z.number().positive().optional(),
  knee: z.number().positive().optional(),
  bottom: z.number().positive().optional(),
  inseam: z.number().positive().optional(),
  // Turban & Foot
  turbanSize: z.number().min(45).max(75).optional(),
  footSize: z.string().min(1).max(20).optional(),
  fittingType: z.enum(["SLIM", "REGULAR", "COMFORT"]).default("REGULAR"),
  notes: z.string().optional(),
});

// GET /api/custom-tailoring (Admin only — includes linked product)
export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const profiles = await prisma.customTailoringProfile.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            category: true,
          },
        },
      },
    });
    return NextResponse.json(profiles);
  } catch (error) {
    console.error("Error fetching tailoring profiles:", error);
    return NextResponse.json(
      { error: "Failed to fetch tailoring profiles" },
      { status: 500 },
    );
  }
}

// POST /api/custom-tailoring
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = tailoringSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Invalid measurement data", details: result.error.format() },
        { status: 400 },
      );
    }

    const profile = await prisma.customTailoringProfile.create({
      data: result.data,
      include: {
        product: {
          select: { id: true, name: true, category: true },
        },
      },
    });

    return NextResponse.json(profile, { status: 201 });
  } catch (error) {
    console.error("Error creating tailoring profile:", error);
    return NextResponse.json(
      { error: "Failed to save measurements" },
      { status: 500 },
    );
  }
}
