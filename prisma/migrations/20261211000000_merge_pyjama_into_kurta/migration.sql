-- Move any existing PYJAMA records into KURTA (displayed as Kurta/Pyjama)
UPDATE "products" SET "category" = 'KURTA' WHERE "category" = 'PYJAMA';
UPDATE "notification_campaigns" SET "category" = 'KURTA' WHERE "category" = 'PYJAMA';

-- Recreate Category enum without PYJAMA
CREATE TYPE "Category_new" AS ENUM ('SHERWANI', 'KURTA', 'INDO_WESTERN');
ALTER TABLE "products" ALTER COLUMN "category" TYPE "Category_new" USING ("category"::text::"Category_new");
ALTER TABLE "notification_campaigns" ALTER COLUMN "category" TYPE "Category_new" USING ("category"::text::"Category_new");
ALTER TYPE "Category" RENAME TO "Category_old";
ALTER TYPE "Category_new" RENAME TO "Category";
DROP TYPE "Category_old";
