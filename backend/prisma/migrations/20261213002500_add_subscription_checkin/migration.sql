-- AlterTable
ALTER TABLE "UserSubscription" ADD COLUMN     "isCheckedIn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastCheckedInAt" TIMESTAMP(3);
