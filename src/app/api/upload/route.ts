import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { s3Client } from "@/lib/s3";
import { getAdminSession } from "@/lib/auth";
import { z } from "zod";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const uploadSchema = z.object({
  filename: z.string().min(1).max(180),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/avif"]),
  fileSize: z
    .number()
    .int()
    .positive()
    .max(MAX_FILE_SIZE_BYTES, "Image must be 10 MB or smaller")
    .optional(),
});

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const bucket = process.env.AWS_S3_BUCKET_NAME?.trim();
  const region = process.env.AWS_REGION?.trim();
  if (!bucket || !region) {
    return NextResponse.json(
      { error: "S3 storage is not configured" },
      { status: 500 },
    );
  }

  try {
    const body = await request.json();
    const parsed = uploadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid file upload request",
          details: parsed.error.format(),
        },
        { status: 400 },
      );
    }

    const { filename, contentType, fileSize } = parsed.data;
    const safeName = filename
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .replace(/-+/g, "-");
    const uniqueFilename = `products/${Date.now()}-${safeName}`;

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: uniqueFilename,
      ContentType: contentType,
      ...(fileSize ? { ContentLength: fileSize } : {}),
    });

    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 60 });

    const fileUrl = `https://${bucket}.s3.${region}.amazonaws.com/${uniqueFilename}`;

    return NextResponse.json({ signedUrl, fileUrl });
  } catch (error) {
    console.error("Error generating presigned URL:", error);
    return NextResponse.json(
      { error: "Failed to create upload URL" },
      { status: 500 },
    );
  }
}
