-- AlterTable
ALTER TABLE "Party" ADD COLUMN     "creditDays" INTEGER,
ADD COLUMN     "creditLimit" DECIMAL(14,2);

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "altFactor" DECIMAL(14,4),
ADD COLUMN     "altPrice" DECIMAL(14,2),
ADD COLUMN     "altUnit" TEXT,
ALTER COLUMN "purchasePrice" SET DATA TYPE DECIMAL(14,4);

-- AlterTable
ALTER TABLE "StockBatch" ALTER COLUMN "cost" SET DATA TYPE DECIMAL(14,4);

-- AlterTable
ALTER TABLE "StockMovement" ALTER COLUMN "unitCost" SET DATA TYPE DECIMAL(14,4);

-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN     "charges" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "PurchaseItem" ADD COLUMN     "factor" DECIMAL(14,4) NOT NULL DEFAULT 1,
ADD COLUMN     "unit" TEXT;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "chargeTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "charges" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "dueDate" TIMESTAMP(3),
ADD COLUMN     "site" TEXT;

-- AlterTable
ALTER TABLE "InvoiceItem" ADD COLUMN     "chargeAmt" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "factor" DECIMAL(14,4) NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "PartyBrandDiscount" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "percent" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "PartyBrandDiscount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PartyBrandDiscount_adminId_idx" ON "PartyBrandDiscount"("adminId");

-- CreateIndex
CREATE UNIQUE INDEX "PartyBrandDiscount_partyId_brand_key" ON "PartyBrandDiscount"("partyId", "brand");

-- AddForeignKey
ALTER TABLE "PartyBrandDiscount" ADD CONSTRAINT "PartyBrandDiscount_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE CASCADE ON UPDATE CASCADE;
