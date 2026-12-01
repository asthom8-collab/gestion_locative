/*
  Warnings:

  - You are about to drop the `LmnpEntry` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "LmnpAssetKind" AS ENUM ('LAND', 'STRUCTURE', 'ROOF_FACADE', 'INSTALLATIONS', 'FITTINGS', 'FURNITURE', 'WORKS', 'OTHER');

-- DropForeignKey
ALTER TABLE "LmnpEntry" DROP CONSTRAINT "LmnpEntry_propertyId_fkey";

-- DropTable
DROP TABLE "LmnpEntry";

-- DropEnum
DROP TYPE "LmnpEntryType";

-- CreateTable
CREATE TABLE "LmnpSetup" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "openingYear" INTEGER NOT NULL,
    "deferredDepreciation" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deficits" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LmnpSetup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LmnpAsset" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "kind" "LmnpAssetKind" NOT NULL,
    "label" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "years" INTEGER NOT NULL,
    "priorDepreciation" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "interventionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LmnpAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LmnpSetup_propertyId_key" ON "LmnpSetup"("propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "LmnpAsset_interventionId_key" ON "LmnpAsset"("interventionId");

-- CreateIndex
CREATE INDEX "LmnpAsset_propertyId_idx" ON "LmnpAsset"("propertyId");

-- AddForeignKey
ALTER TABLE "LmnpSetup" ADD CONSTRAINT "LmnpSetup_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LmnpAsset" ADD CONSTRAINT "LmnpAsset_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LmnpAsset" ADD CONSTRAINT "LmnpAsset_interventionId_fkey" FOREIGN KEY ("interventionId") REFERENCES "Intervention"("id") ON DELETE SET NULL ON UPDATE CASCADE;
