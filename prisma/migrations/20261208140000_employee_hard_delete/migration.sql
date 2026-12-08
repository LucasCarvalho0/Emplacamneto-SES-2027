-- Employee accounts can be permanently removed while operational records remain
-- available without a link to the deleted identity.
ALTER TABLE "WorkOrder" ALTER COLUMN "importedById" DROP NOT NULL;
ALTER TABLE "OperatorAssignment" ALTER COLUMN "operatorId" DROP NOT NULL;
ALTER TABLE "OperatorAssignment" ALTER COLUMN "assignedById" DROP NOT NULL;
ALTER TABLE "VehicleService" ALTER COLUMN "operatorId" DROP NOT NULL;
ALTER TABLE "ScanEvent" ALTER COLUMN "operatorId" DROP NOT NULL;
ALTER TABLE "OutOfSlotOccurrence" ALTER COLUMN "operatorId" DROP NOT NULL;
ALTER TABLE "LocationHistory" ALTER COLUMN "changedById" DROP NOT NULL;
ALTER TABLE "ServiceClosure" ALTER COLUMN "operatorId" DROP NOT NULL;
ALTER TABLE "ImportBatch" ALTER COLUMN "createdById" DROP NOT NULL;

ALTER TABLE "WorkOrder" DROP CONSTRAINT "WorkOrder_importedById_fkey";
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_importedById_fkey" FOREIGN KEY ("importedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OperatorAssignment" DROP CONSTRAINT "OperatorAssignment_operatorId_fkey";
ALTER TABLE "OperatorAssignment" ADD CONSTRAINT "OperatorAssignment_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OperatorAssignment" DROP CONSTRAINT "OperatorAssignment_assignedById_fkey";
ALTER TABLE "OperatorAssignment" ADD CONSTRAINT "OperatorAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VehicleService" DROP CONSTRAINT "VehicleService_operatorId_fkey";
ALTER TABLE "VehicleService" ADD CONSTRAINT "VehicleService_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ScanEvent" DROP CONSTRAINT "ScanEvent_operatorId_fkey";
ALTER TABLE "ScanEvent" ADD CONSTRAINT "ScanEvent_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OutOfSlotOccurrence" DROP CONSTRAINT "OutOfSlotOccurrence_operatorId_fkey";
ALTER TABLE "OutOfSlotOccurrence" ADD CONSTRAINT "OutOfSlotOccurrence_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LocationHistory" DROP CONSTRAINT "LocationHistory_changedById_fkey";
ALTER TABLE "LocationHistory" ADD CONSTRAINT "LocationHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ServiceClosure" DROP CONSTRAINT "ServiceClosure_operatorId_fkey";
ALTER TABLE "ServiceClosure" ADD CONSTRAINT "ServiceClosure_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ImportBatch" DROP CONSTRAINT "ImportBatch_createdById_fkey";
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Preserve append-only rows while removing exact identity strings from their JSON payloads.
CREATE OR REPLACE FUNCTION sese_redact_employee_json(value jsonb) RETURNS jsonb AS $$
DECLARE
  pii text[];
BEGIN
  IF value IS NULL THEN RETURN NULL; END IF;
  SELECT COALESCE(array_agg(item), ARRAY[]::text[]) INTO pii
    FROM jsonb_array_elements_text(COALESCE(NULLIF(current_setting('sese.employee_pii', true), '')::jsonb, '[]'::jsonb)) AS items(item);
  IF jsonb_typeof(value) = 'object' THEN
    SELECT COALESCE(jsonb_object_agg(key, sese_redact_employee_json(item_value)), '{}'::jsonb) INTO value
      FROM jsonb_each(value) AS entries(key, item_value);
    RETURN value;
  ELSIF jsonb_typeof(value) = 'array' THEN
    SELECT COALESCE(jsonb_agg(sese_redact_employee_json(item_value)), '[]'::jsonb) INTO value
      FROM jsonb_array_elements(value) AS items(item_value);
    RETURN value;
  ELSIF jsonb_typeof(value) = 'string' AND value #>> '{}' = ANY(pii) THEN
    RETURN to_jsonb('[COLABORADOR EXCLUÍDO]'::text);
  END IF;
  RETURN value;
END;
$$ LANGUAGE plpgsql STABLE;

-- A deletion may update only identity references and exact identity strings in JSON.
-- No other field may change and append-only rows cannot be deleted.
CREATE OR REPLACE FUNCTION sese_block_mutation() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF TG_TABLE_NAME = 'ScanEvent'
      AND OLD."operatorId" IS NOT NULL AND NEW."operatorId" IS NULL
      AND to_jsonb(NEW) - 'operatorId' - 'responseJson' = to_jsonb(OLD) - 'operatorId' - 'responseJson'
      AND NEW."responseJson" IS NOT DISTINCT FROM sese_redact_employee_json(OLD."responseJson") THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME = 'ServiceClosure'
      AND OLD."operatorId" IS NOT NULL AND NEW."operatorId" IS NULL
      AND to_jsonb(NEW) - 'operatorId' = to_jsonb(OLD) - 'operatorId' THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME = 'AuditLog'
      AND OLD."userId" IS NOT NULL AND NEW."userId" IS NULL
      AND to_jsonb(NEW) - 'userId' - 'previousData' - 'newData' = to_jsonb(OLD) - 'userId' - 'previousData' - 'newData'
      AND NEW."previousData" IS NOT DISTINCT FROM sese_redact_employee_json(OLD."previousData")
      AND NEW."newData" IS NOT DISTINCT FROM sese_redact_employee_json(OLD."newData") THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME = 'AuditLog'
      AND NEW."userId" IS NOT DISTINCT FROM OLD."userId"
      AND to_jsonb(NEW) - 'previousData' - 'newData' = to_jsonb(OLD) - 'previousData' - 'newData'
      AND NEW."previousData" IS NOT DISTINCT FROM sese_redact_employee_json(OLD."previousData")
      AND NEW."newData" IS NOT DISTINCT FROM sese_redact_employee_json(OLD."newData")
      AND (NEW."previousData" IS DISTINCT FROM OLD."previousData" OR NEW."newData" IS DISTINCT FROM OLD."newData") THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME = 'LocationHistory'
      AND OLD."changedById" IS NOT NULL AND NEW."changedById" IS NULL
      AND to_jsonb(NEW) - 'changedById' = to_jsonb(OLD) - 'changedById' THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Registro histórico imutável: % em % não é permitido', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;
