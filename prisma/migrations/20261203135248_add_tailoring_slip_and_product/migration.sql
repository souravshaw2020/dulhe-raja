-- AlterTable
ALTER TABLE "custom_tailoring_profiles" ADD COLUMN     "af" DECIMAL(5,2),
ADD COLUMN     "belly" DECIMAL(5,2),
ADD COLUMN     "bottom" DECIMAL(5,2),
ADD COLUMN     "crossBack" DECIMAL(5,2),
ADD COLUMN     "hf" DECIMAL(5,2),
ADD COLUMN     "knee" DECIMAL(5,2),
ADD COLUMN     "productId" TEXT,
ADD COLUMN     "thigh" DECIMAL(5,2),
ADD COLUMN     "upperHip" DECIMAL(5,2);

-- CreateIndex
CREATE INDEX "custom_tailoring_profiles_productId_idx" ON "custom_tailoring_profiles"("productId");

-- AddForeignKey
ALTER TABLE "custom_tailoring_profiles" ADD CONSTRAINT "custom_tailoring_profiles_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
