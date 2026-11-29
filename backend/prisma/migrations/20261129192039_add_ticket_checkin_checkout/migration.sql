-- AlterEnum
ALTER TYPE "TicketStatus" ADD VALUE 'CHECKED_IN';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ValidationResult" ADD VALUE 'CHECK_IN';
ALTER TYPE "ValidationResult" ADD VALUE 'CHECK_OUT';

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "checkedInAt" TIMESTAMP(3);
