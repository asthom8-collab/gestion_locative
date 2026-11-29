-- CreateTable
CREATE TABLE "HouseholdLink" (
    "id" TEXT NOT NULL,
    "firstId" TEXT NOT NULL,
    "secondId" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HouseholdLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HouseholdLink_firstId_key" ON "HouseholdLink"("firstId");

-- CreateIndex
CREATE UNIQUE INDEX "HouseholdLink_secondId_key" ON "HouseholdLink"("secondId");

-- AddForeignKey
ALTER TABLE "HouseholdLink" ADD CONSTRAINT "HouseholdLink_firstId_fkey" FOREIGN KEY ("firstId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HouseholdLink" ADD CONSTRAINT "HouseholdLink_secondId_fkey" FOREIGN KEY ("secondId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
