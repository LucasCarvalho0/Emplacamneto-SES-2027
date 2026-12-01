-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'OPERATOR');

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('RETIRA_CHAVE', 'NAO_RETIRA_CHAVE');

-- CreateEnum
CREATE TYPE "WorkOrderStatus" AS ENUM ('OPEN', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VehicleStatus" AS ENUM ('IMPORTED', 'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'OUT_OF_SLOT', 'COMPLETED', 'CANCELLED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VehicleAssignmentStatus" AS ENUM ('ACTIVE', 'REPLACED');

-- CreateEnum
CREATE TYPE "ServiceStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ScanEventType" AS ENUM ('START', 'SECOND_READ', 'FINISH', 'REJECTED');

-- CreateEnum
CREATE TYPE "OccurrenceStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('PREVIEW', 'CONFIRMED', 'DISCARDED');

-- CreateEnum
CREATE TYPE "Zone" AS ENUM ('INTERNAL', 'EXTERNAL');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "email" TEXT,
    "registrationNumber" TEXT,
    "passwordHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "failedLogins" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrder" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "sourceFileName" TEXT NOT NULL,
    "sourceFileHash" TEXT NOT NULL,
    "serviceDate" DATE NOT NULL,
    "status" "WorkOrderStatus" NOT NULL DEFAULT 'OPEN',
    "importedById" TEXT NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" TEXT NOT NULL,
    "vin" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrderVehicle" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "plate" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "document" TEXT NOT NULL,
    "keysQty" INTEGER,
    "category" "Category" NOT NULL,
    "originalLocation" TEXT NOT NULL,
    "currentLocation" TEXT NOT NULL,
    "status" "VehicleStatus" NOT NULL DEFAULT 'PENDING',
    "sequence" INTEGER NOT NULL,
    "sourceSheet" TEXT NOT NULL,
    "sourceRow" INTEGER NOT NULL,
    "rawData" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkOrderVehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperatorAssignment" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "operatorId" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "assignedById" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "OperatorAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleAssignment" (
    "id" TEXT NOT NULL,
    "workOrderVehicleId" TEXT NOT NULL,
    "operatorAssignmentId" TEXT NOT NULL,
    "status" "VehicleAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "replacedAt" TIMESTAMP(3),
    "reason" TEXT,

    CONSTRAINT "VehicleAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleService" (
    "id" TEXT NOT NULL,
    "workOrderVehicleId" TEXT NOT NULL,
    "operatorId" TEXT NOT NULL,
    "status" "ServiceStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "startedAt" TIMESTAMP(3) NOT NULL,
    "secondReadAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "durationSeconds" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleService_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScanEvent" (
    "id" TEXT NOT NULL,
    "vehicleServiceId" TEXT,
    "workOrderVehicleId" TEXT,
    "vinRead" TEXT NOT NULL,
    "operatorId" TEXT NOT NULL,
    "eventType" "ScanEventType" NOT NULL,
    "result" TEXT NOT NULL,
    "message" TEXT,
    "operationId" TEXT,
    "responseJson" JSONB,
    "deviceIdentifier" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScanEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutOfSlotOccurrence" (
    "id" TEXT NOT NULL,
    "workOrderVehicleId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "operatorId" TEXT NOT NULL,
    "originalLocation" TEXT NOT NULL,
    "reason" TEXT,
    "status" "OccurrenceStatus" NOT NULL DEFAULT 'OPEN',
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "newLocation" TEXT,
    "adminNote" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,

    CONSTRAINT "OutOfSlotOccurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocationHistory" (
    "id" TEXT NOT NULL,
    "workOrderVehicleId" TEXT NOT NULL,
    "previousLocation" TEXT NOT NULL,
    "newLocation" TEXT NOT NULL,
    "changedById" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,

    CONSTRAINT "LocationHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceClosure" (
    "id" TEXT NOT NULL,
    "operatorAssignmentId" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "operatorId" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "totalAssigned" INTEGER NOT NULL,
    "totalCompleted" INTEGER NOT NULL,
    "firstStartedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "durationSeconds" INTEGER NOT NULL,

    CONSTRAINT "ServiceClosure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportBatch" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "fileBytes" BYTEA NOT NULL,
    "status" "ImportStatus" NOT NULL DEFAULT 'PREVIEW',
    "stats" JSONB NOT NULL,
    "parsedRows" JSONB NOT NULL,
    "issues" JSONB NOT NULL,
    "unknownHeaders" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "workOrderId" TEXT,

    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocationRule" (
    "id" TEXT NOT NULL,
    "pattern" TEXT NOT NULL,
    "zone" "Zone" NOT NULL,
    "priority" INTEGER NOT NULL,
    "description" TEXT,

    CONSTRAINT "LocationRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "previousData" JSONB,
    "newData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_registrationNumber_key" ON "User"("registrationNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrder_code_key" ON "WorkOrder"("code");

-- CreateIndex
CREATE INDEX "WorkOrder_status_idx" ON "WorkOrder"("status");

-- CreateIndex
CREATE INDEX "WorkOrder_serviceDate_idx" ON "WorkOrder"("serviceDate");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_vin_key" ON "Vehicle"("vin");

-- CreateIndex
CREATE INDEX "WorkOrderVehicle_vehicleId_idx" ON "WorkOrderVehicle"("vehicleId");

-- CreateIndex
CREATE INDEX "WorkOrderVehicle_plate_idx" ON "WorkOrderVehicle"("plate");

-- CreateIndex
CREATE INDEX "WorkOrderVehicle_workOrderId_status_idx" ON "WorkOrderVehicle"("workOrderId", "status");

-- CreateIndex
CREATE INDEX "WorkOrderVehicle_workOrderId_category_idx" ON "WorkOrderVehicle"("workOrderId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrderVehicle_workOrderId_vehicleId_key" ON "WorkOrderVehicle"("workOrderId", "vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrderVehicle_workOrderId_plate_key" ON "WorkOrderVehicle"("workOrderId", "plate");

-- CreateIndex
CREATE INDEX "OperatorAssignment_operatorId_status_idx" ON "OperatorAssignment"("operatorId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "OperatorAssignment_workOrderId_operatorId_category_key" ON "OperatorAssignment"("workOrderId", "operatorId", "category");

-- CreateIndex
CREATE INDEX "VehicleAssignment_workOrderVehicleId_status_idx" ON "VehicleAssignment"("workOrderVehicleId", "status");

-- CreateIndex
CREATE INDEX "VehicleAssignment_operatorAssignmentId_status_idx" ON "VehicleAssignment"("operatorAssignmentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleService_workOrderVehicleId_key" ON "VehicleService"("workOrderVehicleId");

-- CreateIndex
CREATE INDEX "VehicleService_operatorId_completedAt_idx" ON "VehicleService"("operatorId", "completedAt");

-- CreateIndex
CREATE INDEX "ScanEvent_vinRead_idx" ON "ScanEvent"("vinRead");

-- CreateIndex
CREATE INDEX "ScanEvent_workOrderVehicleId_idx" ON "ScanEvent"("workOrderVehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "ScanEvent_operatorId_operationId_key" ON "ScanEvent"("operatorId", "operationId");

-- CreateIndex
CREATE INDEX "OutOfSlotOccurrence_status_idx" ON "OutOfSlotOccurrence"("status");

-- CreateIndex
CREATE INDEX "OutOfSlotOccurrence_workOrderVehicleId_idx" ON "OutOfSlotOccurrence"("workOrderVehicleId");

-- CreateIndex
CREATE INDEX "LocationHistory_workOrderVehicleId_idx" ON "LocationHistory"("workOrderVehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceClosure_operatorAssignmentId_key" ON "ServiceClosure"("operatorAssignmentId");

-- CreateIndex
CREATE INDEX "ServiceClosure_workOrderId_idx" ON "ServiceClosure"("workOrderId");

-- CreateIndex
CREATE INDEX "ServiceClosure_operatorId_idx" ON "ServiceClosure"("operatorId");

-- CreateIndex
CREATE UNIQUE INDEX "ImportBatch_workOrderId_key" ON "ImportBatch"("workOrderId");

-- CreateIndex
CREATE INDEX "ImportBatch_fileHash_idx" ON "ImportBatch"("fileHash");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_importedById_fkey" FOREIGN KEY ("importedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderVehicle" ADD CONSTRAINT "WorkOrderVehicle_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderVehicle" ADD CONSTRAINT "WorkOrderVehicle_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatorAssignment" ADD CONSTRAINT "OperatorAssignment_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatorAssignment" ADD CONSTRAINT "OperatorAssignment_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatorAssignment" ADD CONSTRAINT "OperatorAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleAssignment" ADD CONSTRAINT "VehicleAssignment_workOrderVehicleId_fkey" FOREIGN KEY ("workOrderVehicleId") REFERENCES "WorkOrderVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleAssignment" ADD CONSTRAINT "VehicleAssignment_operatorAssignmentId_fkey" FOREIGN KEY ("operatorAssignmentId") REFERENCES "OperatorAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleService" ADD CONSTRAINT "VehicleService_workOrderVehicleId_fkey" FOREIGN KEY ("workOrderVehicleId") REFERENCES "WorkOrderVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleService" ADD CONSTRAINT "VehicleService_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScanEvent" ADD CONSTRAINT "ScanEvent_vehicleServiceId_fkey" FOREIGN KEY ("vehicleServiceId") REFERENCES "VehicleService"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScanEvent" ADD CONSTRAINT "ScanEvent_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutOfSlotOccurrence" ADD CONSTRAINT "OutOfSlotOccurrence_workOrderVehicleId_fkey" FOREIGN KEY ("workOrderVehicleId") REFERENCES "WorkOrderVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutOfSlotOccurrence" ADD CONSTRAINT "OutOfSlotOccurrence_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutOfSlotOccurrence" ADD CONSTRAINT "OutOfSlotOccurrence_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutOfSlotOccurrence" ADD CONSTRAINT "OutOfSlotOccurrence_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutOfSlotOccurrence" ADD CONSTRAINT "OutOfSlotOccurrence_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocationHistory" ADD CONSTRAINT "LocationHistory_workOrderVehicleId_fkey" FOREIGN KEY ("workOrderVehicleId") REFERENCES "WorkOrderVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocationHistory" ADD CONSTRAINT "LocationHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceClosure" ADD CONSTRAINT "ServiceClosure_operatorAssignmentId_fkey" FOREIGN KEY ("operatorAssignmentId") REFERENCES "OperatorAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceClosure" ADD CONSTRAINT "ServiceClosure_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceClosure" ADD CONSTRAINT "ServiceClosure_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- SESE_EXTRA_SQL
-- Regras que o Prisma não expressa: índices parciais e imutabilidade por trigger.

-- Um mesmo chassi não pode estar em duas linhas ativas (não concluídas/canceladas) ao mesmo tempo.
CREATE UNIQUE INDEX "wov_vehicle_active_uniq"
  ON "WorkOrderVehicle" ("vehicleId")
  WHERE "status" NOT IN ('COMPLETED', 'CANCELLED');

-- Uma linha de OS só pode ter UMA atribuição ativa.
CREATE UNIQUE INDEX "vehicle_assignment_active_uniq"
  ON "VehicleAssignment" ("workOrderVehicleId")
  WHERE "status" = 'ACTIVE';

-- Imutabilidade do histórico.
CREATE OR REPLACE FUNCTION sese_block_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Registro histórico imutável: % em % não é permitido', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER scan_event_immutable BEFORE UPDATE OR DELETE ON "ScanEvent"
  FOR EACH ROW EXECUTE FUNCTION sese_block_mutation();
CREATE TRIGGER service_closure_immutable BEFORE UPDATE OR DELETE ON "ServiceClosure"
  FOR EACH ROW EXECUTE FUNCTION sese_block_mutation();
CREATE TRIGGER audit_log_immutable BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION sese_block_mutation();
CREATE TRIGGER location_history_immutable BEFORE UPDATE OR DELETE ON "LocationHistory"
  FOR EACH ROW EXECUTE FUNCTION sese_block_mutation();
