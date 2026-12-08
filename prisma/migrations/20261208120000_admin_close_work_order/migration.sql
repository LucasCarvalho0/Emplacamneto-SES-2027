ALTER TYPE "ServiceStatus" ADD VALUE 'CANCELLED';

ALTER TABLE "WorkOrder"
  ADD COLUMN "closeReason" VARCHAR(1000),
  ADD COLUMN "closedById" TEXT;

CREATE INDEX "WorkOrder_closedById_idx" ON "WorkOrder"("closedById");

ALTER TABLE "WorkOrder"
  ADD CONSTRAINT "WorkOrder_closedById_fkey"
  FOREIGN KEY ("closedById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
