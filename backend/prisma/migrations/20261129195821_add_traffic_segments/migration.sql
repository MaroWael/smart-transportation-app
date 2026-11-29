-- CreateEnum
CREATE TYPE "CongestionLevel" AS ENUM ('LOW', 'MODERATE', 'HIGH');

-- CreateTable
CREATE TABLE "TrafficSegment" (
    "id" TEXT NOT NULL,
    "busRouteId" TEXT NOT NULL,
    "segmentName" TEXT NOT NULL,
    "corridorWeight" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "congestionLevel" "CongestionLevel" NOT NULL DEFAULT 'MODERATE',
    "congestionScore" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "averageSpeedKmh" DOUBLE PRECISION NOT NULL DEFAULT 22,
    "delayMinutes" INTEGER NOT NULL DEFAULT 5,
    "startLat" DOUBLE PRECISION NOT NULL,
    "startLng" DOUBLE PRECISION NOT NULL,
    "endLat" DOUBLE PRECISION NOT NULL,
    "endLng" DOUBLE PRECISION NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrafficSegment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TrafficSegment_congestionLevel_idx" ON "TrafficSegment"("congestionLevel");

-- CreateIndex
CREATE INDEX "TrafficSegment_busRouteId_idx" ON "TrafficSegment"("busRouteId");

-- CreateIndex
CREATE UNIQUE INDEX "TrafficSegment_busRouteId_segmentName_key" ON "TrafficSegment"("busRouteId", "segmentName");

-- AddForeignKey
ALTER TABLE "TrafficSegment" ADD CONSTRAINT "TrafficSegment_busRouteId_fkey" FOREIGN KEY ("busRouteId") REFERENCES "BusRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;
