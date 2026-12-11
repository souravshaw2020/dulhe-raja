import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/auth";
import { parseCsv } from "@/lib/csv";
import { isValidPhone, normalizePhone } from "@/lib/notifications";
import { z } from "zod";

const IMPORT_TABLES = new Set([
  "products",
  "variants",
  "images",
  "subscribers",
  "tailoring",
]);

const toBoolean = (val: string | undefined, defaultVal: boolean): boolean => {
  if (!val || val.trim() === "") return defaultVal;
  const lower = val.trim().toLowerCase();
  if (["true", "1", "yes"].includes(lower)) return true;
  if (["false", "0", "no"].includes(lower)) return false;
  return defaultVal;
};

const toOptionalNumber = (
  val: string | undefined,
): number | null | "INVALID" => {
  if (!val || val.trim() === "") return null;
  const num = Number(val.trim());
  return Number.isNaN(num) ? "INVALID" : num;
};

const productRowSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(3, "name must be at least 3 chars"),
  description: z.string().optional(),
  category: z.preprocess(
    (v) => {
      const s = typeof v === "string" ? v.trim().toUpperCase() : v;
      return s === "PYJAMA" || s === "KURTA/PYJAMA" || s === "KURTA_PYJAMA"
        ? "KURTA"
        : s;
    },
    z.enum(["SHERWANI", "KURTA", "INDO_WESTERN"]),
  ),
  fabricType: z.string().min(1, "fabricType is required"),
  basePrice: z.coerce.number().positive("basePrice must be > 0"),
  discountPercent: z.string().optional(),
  allowsCustomTailoring: z.string().optional(),
  color: z.string().optional(),
  size: z.string().optional(),
  sku: z.string().optional(),
  stock: z.string().optional(),
  s3Url: z.string().optional(),
});

const variantRowSchema = z.object({
  id: z.string().optional(),
  productId: z.string().min(1, "productId is required"),
  color: z.string().min(1, "color is required"),
  size: z.string().min(1, "size is required"),
  sku: z.string().min(3, "sku must be at least 3 chars"),
  stock: z.coerce.number().int().nonnegative().default(0),
  priceAdjustment: z.string().optional(),
});

const imageRowSchema = z.object({
  id: z.string().optional(),
  productId: z.string().min(1, "productId is required"),
  s3Url: z.string().url("Valid s3Url is required"),
  altText: z.string().optional(),
  isPrimary: z.string().optional(),
});

const subscriberRowSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  phone: z
    .string()
    .refine(isValidPhone, "Valid phone (10–15 digits) is required"),
  whatsappOptIn: z.string().optional(),
  smsOptIn: z.string().optional(),
  isActive: z.string().optional(),
});

const tailoringRowSchema = z.object({
  id: z.string().optional(),
  customerName: z.string().min(2, "customerName is required"),
  customerPhone: z
    .string()
    .refine(isValidPhone, "Valid customerPhone (10–15 digits) is required"),
  customerEmail: z.string().email().optional().or(z.literal("")),
  chest: z.coerce.number().positive("chest must be > 0"),
  waist: z.coerce.number().positive("waist must be > 0"),
  shoulderWidth: z.coerce.number().positive("shoulderWidth must be > 0"),
  armLength: z.coerce.number().positive("armLength must be > 0"),
  kurtaLength: z.string().optional(),
  neck: z.string().optional(),
  hip: z.string().optional(),
  pyjamaLength: z.string().optional(),
  inseam: z.string().optional(),
  turbanSize: z.string().optional(),
  footSize: z.string().optional(),
  fittingType: z
    .enum(["SLIM", "REGULAR", "COMFORT"])
    .optional()
    .or(z.literal("")),
  notes: z.string().optional(),
});

async function extractPayload(
  request: Request,
): Promise<{ csvText: string | null; syncDelete: boolean }> {
  const { searchParams } = new URL(request.url);
  let syncDelete = searchParams.get("syncDelete") === "true";
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    if (formData.get("syncDelete") === "true") syncDelete = true;
    const file = formData.get("file");
    return {
      csvText: file instanceof File ? await file.text() : null,
      syncDelete,
    };
  }

  if (contentType.includes("application/json")) {
    const body = (await request.json()) as {
      csv?: unknown;
      syncDelete?: unknown;
    };
    if (body.syncDelete === true) syncDelete = true;
    return {
      csvText: typeof body.csv === "string" ? body.csv : null,
      syncDelete,
    };
  }

  return { csvText: await request.text(), syncDelete };
}

// POST /api/import/[table] (Admin only)
export async function POST(
  request: Request,
  { params }: { params: Promise<{ table: string }> },
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { table } = await params;

    if (!IMPORT_TABLES.has(table)) {
      return NextResponse.json(
        {
          error: "Invalid import table",
          availableTables: Array.from(IMPORT_TABLES),
        },
        { status: 400 },
      );
    }

    const { csvText, syncDelete } = await extractPayload(request);
    if (!csvText || !csvText.trim()) {
      return NextResponse.json(
        { error: "CSV file or content is required" },
        { status: 400 },
      );
    }

    const rows = parseCsv(csvText);
    const hasHeader = csvText.replace(/^\uFEFF/, "").trim().length > 0;
    if (rows.length === 0 && (!syncDelete || !hasHeader)) {
      return NextResponse.json(
        { error: "CSV must include a header row and at least one data row" },
        { status: 400 },
      );
    }

    let imported = 0;
    let updated = 0;
    let deleted = 0;
    const keptIds = new Set<string>();
    const keptPhones = new Set<string>();
    const errors: { row: number; error: string }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const rowNumber = i + 2;
      const rawRow = rows[i];

      try {
        if (table === "products") {
          const parsed = productRowSchema.safeParse(rawRow);
          if (!parsed.success) {
            errors.push({
              row: rowNumber,
              error: parsed.error.issues.map((iss) => iss.message).join("; "),
            });
            continue;
          }

          const d = parsed.data;
          const rawDiscount = toOptionalNumber(d.discountPercent);
          if (
            rawDiscount === "INVALID" ||
            (rawDiscount !== null &&
              (!Number.isInteger(rawDiscount) ||
                rawDiscount < 0 ||
                rawDiscount > 99))
          ) {
            errors.push({
              row: rowNumber,
              error: "discountPercent must be a whole number between 0 and 99",
            });
            continue;
          }
          const discountPercent =
            rawDiscount && rawDiscount > 0 ? rawDiscount : null;

          const existing = d.id?.trim()
            ? await prisma.product.findUnique({ where: { id: d.id.trim() } })
            : null;

          if (existing) {
            await prisma.product.update({
              where: { id: existing.id },
              data: {
                name: d.name,
                description: d.description || null,
                category: d.category,
                fabricType: d.fabricType,
                basePrice: d.basePrice,
                discountPercent,
                allowsCustomTailoring: toBoolean(d.allowsCustomTailoring, true),
              },
            });
            keptIds.add(existing.id);
            updated++;
          } else {
            const hasVariant = Boolean(d.sku && d.color && d.size);
            const hasImage = Boolean(d.s3Url && d.s3Url.startsWith("http"));

            const created = await prisma.product.create({
              data: {
                name: d.name,
                description: d.description || undefined,
                category: d.category,
                fabricType: d.fabricType,
                basePrice: d.basePrice,
                discountPercent,
                allowsCustomTailoring: toBoolean(d.allowsCustomTailoring, true),
                ...(hasVariant && d.sku && d.color && d.size
                  ? {
                      variants: {
                        create: {
                          color: d.color,
                          size: d.size,
                          sku: d.sku,
                          stock: d.stock
                            ? Math.max(0, parseInt(d.stock, 10) || 0)
                            : 0,
                        },
                      },
                    }
                  : {}),
                ...(hasImage && d.s3Url
                  ? {
                      images: {
                        create: {
                          s3Url: d.s3Url,
                          isPrimary: true,
                        },
                      },
                    }
                  : {}),
              },
            });
            keptIds.add(created.id);
            imported++;
          }
        } else if (table === "variants") {
          const parsed = variantRowSchema.safeParse(rawRow);
          if (!parsed.success) {
            errors.push({
              row: rowNumber,
              error: parsed.error.issues.map((iss) => iss.message).join("; "),
            });
            continue;
          }

          const d = parsed.data;
          const adjustment = toOptionalNumber(d.priceAdjustment);
          if (adjustment === "INVALID") {
            errors.push({
              row: rowNumber,
              error: "Invalid priceAdjustment number",
            });
            continue;
          }

          const existingById = d.id?.trim()
            ? await prisma.productVariant.findUnique({
                where: { id: d.id.trim() },
              })
            : null;
          const existing =
            existingById ??
            (await prisma.productVariant.findUnique({
              where: { sku: d.sku },
            }));

          if (existing) {
            await prisma.productVariant.update({
              where: { id: existing.id },
              data: {
                productId: d.productId,
                color: d.color,
                size: d.size,
                sku: d.sku,
                stock: d.stock,
                priceAdjustment: adjustment,
              },
            });
            keptIds.add(existing.id);
            updated++;
          } else {
            const created = await prisma.productVariant.create({
              data: {
                productId: d.productId,
                color: d.color,
                size: d.size,
                sku: d.sku,
                stock: d.stock,
                priceAdjustment: adjustment,
              },
            });
            keptIds.add(created.id);
            imported++;
          }
        } else if (table === "images") {
          const parsed = imageRowSchema.safeParse(rawRow);
          if (!parsed.success) {
            errors.push({
              row: rowNumber,
              error: parsed.error.issues.map((iss) => iss.message).join("; "),
            });
            continue;
          }

          const d = parsed.data;
          const existing = d.id?.trim()
            ? await prisma.productImage.findUnique({
                where: { id: d.id.trim() },
              })
            : null;

          if (existing) {
            await prisma.productImage.update({
              where: { id: existing.id },
              data: {
                productId: d.productId,
                s3Url: d.s3Url,
                altText: d.altText || null,
                isPrimary: toBoolean(d.isPrimary, false),
              },
            });
            keptIds.add(existing.id);
            updated++;
          } else {
            const created = await prisma.productImage.create({
              data: {
                productId: d.productId,
                s3Url: d.s3Url,
                altText: d.altText || null,
                isPrimary: toBoolean(d.isPrimary, false),
              },
            });
            keptIds.add(created.id);
            imported++;
          }
        } else if (table === "subscribers") {
          const parsed = subscriberRowSchema.safeParse(rawRow);
          if (!parsed.success) {
            errors.push({
              row: rowNumber,
              error: parsed.error.issues.map((iss) => iss.message).join("; "),
            });
            continue;
          }

          const d = parsed.data;
          const phone = normalizePhone(d.phone);
          const existing = await prisma.customerSubscriber.findUnique({
            where: { phone },
          });

          await prisma.customerSubscriber.upsert({
            where: { phone },
            update: {
              ...(d.name ? { name: d.name } : {}),
              whatsappOptIn: toBoolean(d.whatsappOptIn, true),
              smsOptIn: toBoolean(d.smsOptIn, true),
              isActive: toBoolean(d.isActive, true),
            },
            create: {
              name: d.name || undefined,
              phone,
              whatsappOptIn: toBoolean(d.whatsappOptIn, true),
              smsOptIn: toBoolean(d.smsOptIn, true),
              isActive: toBoolean(d.isActive, true),
            },
          });

          keptPhones.add(phone);
          if (existing) updated++;
          else imported++;
        } else if (table === "tailoring") {
          const parsed = tailoringRowSchema.safeParse(rawRow);
          if (!parsed.success) {
            errors.push({
              row: rowNumber,
              error: parsed.error.issues.map((iss) => iss.message).join("; "),
            });
            continue;
          }

          const d = parsed.data;
          const kurtaLength = toOptionalNumber(d.kurtaLength);
          const neck = toOptionalNumber(d.neck);
          const hip = toOptionalNumber(d.hip);
          const pyjamaLength = toOptionalNumber(d.pyjamaLength);
          const inseam = toOptionalNumber(d.inseam);
          const turbanSize = toOptionalNumber(d.turbanSize);

          if (
            kurtaLength === "INVALID" ||
            neck === "INVALID" ||
            hip === "INVALID" ||
            pyjamaLength === "INVALID" ||
            inseam === "INVALID" ||
            turbanSize === "INVALID"
          ) {
            errors.push({
              row: rowNumber,
              error:
                "Optional measurement fields must be valid numbers when provided",
            });
            continue;
          }

          const existing = d.id?.trim()
            ? await prisma.customTailoringProfile.findUnique({
                where: { id: d.id.trim() },
              })
            : null;

          const data = {
            customerName: d.customerName,
            customerPhone: normalizePhone(d.customerPhone),
            customerEmail: d.customerEmail || null,
            chest: d.chest,
            waist: d.waist,
            shoulderWidth: d.shoulderWidth,
            armLength: d.armLength,
            kurtaLength,
            neck,
            hip,
            pyjamaLength,
            inseam,
            turbanSize,
            footSize: d.footSize?.trim() || null,
            fittingType: d.fittingType || "REGULAR",
            notes: d.notes || null,
          };

          if (existing) {
            await prisma.customTailoringProfile.update({
              where: { id: existing.id },
              data,
            });
            keptIds.add(existing.id);
            updated++;
          } else {
            const created = await prisma.customTailoringProfile.create({
              data,
            });
            keptIds.add(created.id);
            imported++;
          }
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Database error";
        errors.push({ row: rowNumber, error: message });
      }
    }

    if (syncDelete && errors.length === 0) {
      if (table === "products") {
        const toRemove = await prisma.product.findMany({
          where: { id: { notIn: Array.from(keptIds) } },
          select: { id: true, name: true },
        });
        for (const item of toRemove) {
          try {
            await prisma.product.delete({ where: { id: item.id } });
            deleted++;
          } catch (err: unknown) {
            if (
              err instanceof Prisma.PrismaClientKnownRequestError &&
              err.code === "P2003"
            ) {
              errors.push({
                row: 0,
                error: `Cannot delete "${item.name}" (${item.id}) because it is linked to an existing order`,
              });
            } else {
              throw err;
            }
          }
        }
      } else if (table === "variants") {
        const res = await prisma.productVariant.deleteMany({
          where: { id: { notIn: Array.from(keptIds) } },
        });
        deleted = res.count;
      } else if (table === "images") {
        const res = await prisma.productImage.deleteMany({
          where: { id: { notIn: Array.from(keptIds) } },
        });
        deleted = res.count;
      } else if (table === "subscribers") {
        const res = await prisma.customerSubscriber.deleteMany({
          where: { phone: { notIn: Array.from(keptPhones) } },
        });
        deleted = res.count;
      } else if (table === "tailoring") {
        const res = await prisma.customTailoringProfile.deleteMany({
          where: { id: { notIn: Array.from(keptIds) } },
        });
        deleted = res.count;
      }
    }

    return NextResponse.json(
      {
        table,
        totalRows: rows.length,
        imported,
        updated,
        deleted,
        skipped: errors.length,
        errors,
      },
      {
        status:
          errors.length > 0 && imported === 0 && updated === 0 && deleted === 0
            ? 400
            : 200,
      },
    );
  } catch (error) {
    console.error("CSV import error:", error);
    return NextResponse.json(
      { error: "Failed to import CSV" },
      { status: 500 },
    );
  }
}
