DROP INDEX "OperatorAssignment_workOrderId_operatorId_category_key";
ALTER TABLE "OperatorAssignment" ADD COLUMN "batchNumber" INTEGER NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX "OperatorAssignment_workOrderId_operatorId_category_batchNumber_key"
  ON "OperatorAssignment"("workOrderId", "operatorId", "category", "batchNumber");
