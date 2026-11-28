-- Add PENDING_VERIFICATION to PaymentStatus and remove RAZORPAY from PaymentMethod
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'PENDING_VERIFICATION';

UPDATE "Payment" SET "method" = 'UPI' WHERE "method"::text = 'RAZORPAY';

CREATE TYPE "PaymentMethod_new" AS ENUM ('MOCK_PAYMENT', 'CASH', 'UPI');
ALTER TABLE "Payment" ALTER COLUMN "method" TYPE "PaymentMethod_new" USING ("method"::text::"PaymentMethod_new");
DROP TYPE "PaymentMethod";
ALTER TYPE "PaymentMethod_new" RENAME TO "PaymentMethod";

ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "utrNumber" TEXT;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "upiSubmittedAt" TIMESTAMP(3);
