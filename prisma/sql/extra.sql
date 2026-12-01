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
