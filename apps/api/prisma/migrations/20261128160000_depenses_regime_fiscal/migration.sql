-- CreateEnum
CREATE TYPE "TaxRegime" AS ENUM ('MICRO', 'REAL');

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('PROPERTY_TAX', 'INSURANCE', 'MANAGEMENT_FEES', 'CONDO_FEES', 'BORROWER_INSURANCE', 'OTHER');

-- CreateTable
CREATE TABLE "TaxProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "landRegime" "TaxRegime" NOT NULL DEFAULT 'REAL',
    "furnishedRegime" "TaxRegime" NOT NULL DEFAULT 'MICRO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TaxProfile_userId_year_key" ON "TaxProfile"("userId", "year");

-- AddForeignKey
ALTER TABLE "TaxProfile" ADD CONSTRAINT "TaxProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Reprise : un propriétaire d'un bien « LMNP réel » passe au réel en meublé, depuis la 1re année de bail de ses biens LMNP
INSERT INTO "TaxProfile" ("id", "userId", "year", "landRegime", "furnishedRegime", "updatedAt")
SELECT gen_random_uuid()::text, o."userId",
       COALESCE(MIN(EXTRACT(YEAR FROM l."startDate"))::int, EXTRACT(YEAR FROM CURRENT_DATE)::int), 'REAL', 'REAL', CURRENT_TIMESTAMP
FROM "Ownership" o
JOIN "Property" p ON p."id" = o."propertyId"
LEFT JOIN "Lease" l ON l."propertyId" = p."id"
WHERE p."fiscalRegime"::text = 'LMNP_REEL'
GROUP BY o."userId";

-- Nature fiscale du bien : LMNP_MICRO et LMNP_REEL deviennent LMNP ; le choix micro / réel passe au foyer (TaxProfile)
CREATE TYPE "FiscalRegime_new" AS ENUM ('NU', 'PINEL', 'LMNP');
ALTER TABLE "Property" ALTER COLUMN "fiscalRegime" TYPE "FiscalRegime_new" USING (
  CASE WHEN "fiscalRegime"::text IN ('LMNP_MICRO', 'LMNP_REEL') THEN 'LMNP' ELSE "fiscalRegime"::text END::"FiscalRegime_new");
ALTER TYPE "FiscalRegime" RENAME TO "FiscalRegime_old";
ALTER TYPE "FiscalRegime_new" RENAME TO "FiscalRegime";
DROP TYPE "FiscalRegime_old";

-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "expenseId" TEXT;

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "label" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "nonDeductibleAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Expense_propertyId_date_idx" ON "Expense"("propertyId", "date");

-- CreateIndex
CREATE INDEX "Document_expenseId_idx" ON "Document"("expenseId");

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

