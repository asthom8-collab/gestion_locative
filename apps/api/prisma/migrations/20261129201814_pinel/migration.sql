-- CreateTable
CREATE TABLE "PinelInvestment" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "acquisitionDate" TIMESTAMP(3) NOT NULL,
    "completionDate" TIMESTAMP(3),
    "costPrice" DOUBLE PRECISION NOT NULL,
    "initialYears" INTEGER NOT NULL,
    "extensions" INTEGER NOT NULL DEFAULT 0,
    "pinelPlus" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PinelInvestment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PinelInvestment_propertyId_key" ON "PinelInvestment"("propertyId");

-- AddForeignKey
ALTER TABLE "PinelInvestment" ADD CONSTRAINT "PinelInvestment_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;
