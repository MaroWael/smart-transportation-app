-- DropIndex
DROP INDEX "TrafficSegment_busRouteId_segmentName_key";

-- AlterTable
ALTER TABLE "TrafficSegment" ADD COLUMN     "metroLineId" TEXT,
ADD COLUMN     "transportType" "TransportType" NOT NULL DEFAULT 'BUS',
ALTER COLUMN "busRouteId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "TrafficSegment_transportType_idx" ON "TrafficSegment"("transportType");

-- CreateIndex
CREATE INDEX "TrafficSegment_metroLineId_idx" ON "TrafficSegment"("metroLineId");

-- CreateIndex
CREATE UNIQUE INDEX "TrafficSegment_transportType_segmentName_key" ON "TrafficSegment"("transportType", "segmentName");

-- AddForeignKey
ALTER TABLE "TrafficSegment" ADD CONSTRAINT "TrafficSegment_metroLineId_fkey" FOREIGN KEY ("metroLineId") REFERENCES "MetroLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;
