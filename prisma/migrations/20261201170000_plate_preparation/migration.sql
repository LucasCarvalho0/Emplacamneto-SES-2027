CREATE TYPE "PlatePreparationStatus" AS ENUM ('PENDING', 'FOUND', 'NOT_FOUND');

ALTER TABLE "WorkOrderVehicle"
  ADD COLUMN "platePreparationStatus" "PlatePreparationStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "platePreparedAt" TIMESTAMP(3),
  ADD COLUMN "platePreparedById" TEXT;

ALTER TABLE "WorkOrderVehicle"
  ADD CONSTRAINT "WorkOrderVehicle_platePreparedById_fkey"
  FOREIGN KEY ("platePreparedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "WorkOrderVehicle_workOrderId_platePreparationStatus_idx"
  ON "WorkOrderVehicle"("workOrderId", "platePreparationStatus");

ALTER TABLE "OperatorAssignment"
  ADD COLUMN "platePreparationClosedAt" TIMESTAMP(3);

-- Services already started/completed have necessarily passed the physical plate check.
UPDATE "WorkOrderVehicle" AS line
SET "platePreparationStatus" = 'FOUND',
    "platePreparedAt" = COALESCE(service."completedAt", service."startedAt"),
    "platePreparedById" = service."operatorId"
FROM "VehicleService" AS service
WHERE service."workOrderVehicleId" = line."id";

-- Preserve already-ready assignments during rollout; assignments with any unprepared,
-- unfinished vehicle remain open and require the new preparation step.
UPDATE "OperatorAssignment" AS assignment
SET "platePreparationClosedAt" = CURRENT_TIMESTAMP
WHERE EXISTS (
  SELECT 1 FROM "VehicleAssignment" AS va
  WHERE va."operatorAssignmentId" = assignment."id" AND va."status" = 'ACTIVE'
)
AND NOT EXISTS (
  SELECT 1
  FROM "VehicleAssignment" AS va
  JOIN "WorkOrderVehicle" AS line ON line."id" = va."workOrderVehicleId"
  WHERE va."operatorAssignmentId" = assignment."id"
    AND va."status" = 'ACTIVE'
    AND line."status" NOT IN ('COMPLETED', 'CANCELLED')
    AND line."platePreparationStatus" <> 'FOUND'
);
