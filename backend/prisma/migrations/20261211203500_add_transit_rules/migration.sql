-- CreateEnum
CREATE TYPE "RuleCategory" AS ENUM ('METRO_RULE', 'BRT_RULE', 'FINE');

-- CreateTable
CREATE TABLE "TransitRule" (
    "id" TEXT NOT NULL,
    "category" "RuleCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "fineAmount" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransitRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TransitRule_category_sortOrder_idx" ON "TransitRule"("category", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "TransitRule_category_title_key" ON "TransitRule"("category", "title");
