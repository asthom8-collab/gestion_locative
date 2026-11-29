-- CreateEnum
CREATE TYPE "LoanSource" AS ENUM ('PDF', 'MANUAL');

-- AlterEnum
ALTER TYPE "DocumentCategory" ADD VALUE 'LOAN_SCHEDULE';

-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "loanId" TEXT;

-- CreateTable
CREATE TABLE "Loan" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "lender" TEXT,
    "reference" TEXT,
    "principal" DOUBLE PRECISION NOT NULL,
    "durationMonths" INTEGER,
    "rate" DOUBLE PRECISION,
    "source" "LoanSource" NOT NULL,
    "phases" JSONB,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Loan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanInstallment" (
    "id" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "principal" DOUBLE PRECISION NOT NULL,
    "interest" DOUBLE PRECISION NOT NULL,
    "insurance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "remaining" DOUBLE PRECISION NOT NULL,
    "deferredInterest" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "LoanInstallment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Loan_propertyId_idx" ON "Loan"("propertyId");

-- CreateIndex
CREATE INDEX "LoanInstallment_loanId_date_idx" ON "LoanInstallment"("loanId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "LoanInstallment_loanId_rank_key" ON "LoanInstallment"("loanId", "rank");

-- CreateIndex
CREATE INDEX "Document_loanId_idx" ON "Document"("loanId");

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanInstallment" ADD CONSTRAINT "LoanInstallment_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
