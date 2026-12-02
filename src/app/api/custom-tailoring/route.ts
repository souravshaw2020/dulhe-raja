import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/auth";
import { z } from "zod";

const tailoringSchema = z.object({
  customerName: z.string().min(2, "Name is required"),
  customerPhone: z.string().min(10, "Valid phone number required"),
  customerEmail: z.string().email().optional(),
  chest: z.number().positive("Chest measurement required"),
  waist: z.number().positive("Waist measurement required"),
  shoulderWidth: z.number().positive("Shoulder measurement required"),
  armLength: z.number().positive("Arm length required"),
  kurtaLength: z.number().positive().optional(),
  neck: z.number().positive().optional(),
  hip: z.number().positive().optional(),
  pyjamaLength: z.number().positive().optional(),
  inseam: z.number().positive().optional(),
  turbanSize: z.number().min(18).max(28).optional(),
  footSize: z.string().min(1).max(20).optional(),
  fittingType: z.enum(["SLIM", "REGULAR", "COMFORT"]).default("REGULAR"),
  notes: z.string().optional(),
});

// GET /api/custom-tailoring (Admin only)
export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const profiles = await prisma.customTailoringProfile.findMany({
      orderBy: { createdAt: "desc" },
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
