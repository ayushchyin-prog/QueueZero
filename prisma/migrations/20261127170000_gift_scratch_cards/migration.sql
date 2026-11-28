CREATE TYPE "GiftRewardType" AS ENUM ('DISCOUNT', 'CASHBACK');

CREATE TABLE "GiftScratchCard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceOrderId" TEXT NOT NULL,
    "usedOrderId" TEXT,
    "code" TEXT NOT NULL,
    "rewardType" "GiftRewardType" NOT NULL,
    "rewardValue" DOUBLE PRECISION NOT NULL,
    "minOrderAmount" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "isScratched" BOOLEAN NOT NULL DEFAULT false,
    "scratchedAt" TIMESTAMP(3),
    "isRedeemed" BOOLEAN NOT NULL DEFAULT false,
    "redeemedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GiftScratchCard_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GiftScratchCard_sourceOrderId_key" ON "GiftScratchCard"("sourceOrderId");
CREATE UNIQUE INDEX "GiftScratchCard_usedOrderId_key" ON "GiftScratchCard"("usedOrderId");
CREATE UNIQUE INDEX "GiftScratchCard_code_key" ON "GiftScratchCard"("code");
CREATE INDEX "GiftScratchCard_userId_isRedeemed_idx" ON "GiftScratchCard"("userId", "isRedeemed");

ALTER TABLE "GiftScratchCard" ADD CONSTRAINT "GiftScratchCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GiftScratchCard" ADD CONSTRAINT "GiftScratchCard_sourceOrderId_fkey" FOREIGN KEY ("sourceOrderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GiftScratchCard" ADD CONSTRAINT "GiftScratchCard_usedOrderId_fkey" FOREIGN KEY ("usedOrderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
