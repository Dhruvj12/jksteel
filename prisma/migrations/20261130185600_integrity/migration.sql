-- =========================================================================
-- Database-level integrity guarantees for inventory correctness.
-- These hold even if application code has a bug or is bypassed.
-- =========================================================================

-- Physical coil weights can never go negative, and reservations can never
-- exceed the physical weight on hand (prevents over-allocation / overselling).
ALTER TABLE "InventoryCoil"
  ADD CONSTRAINT coil_original_weight_positive CHECK ("originalWeightKg" > 0),
  ADD CONSTRAINT coil_current_weight_nonneg   CHECK ("currentWeightKg" >= 0),
  ADD CONSTRAINT coil_reserved_nonneg         CHECK ("reservedWeightKg" >= 0),
  ADD CONSTRAINT coil_reserved_le_current     CHECK ("reservedWeightKg" <= "currentWeightKg");

ALTER TABLE "StockReservation"
  ADD CONSTRAINT reservation_weight_positive CHECK ("weightKg" > 0);

-- A coil can hold only one ACTIVE reservation per sales order (modify it instead).
CREATE UNIQUE INDEX reservation_one_active_per_coil_order
  ON "StockReservation" ("coilId", "salesOrderId") WHERE status = 'ACTIVE';

ALTER TABLE "PurchaseOrderItem"
  ADD CONSTRAINT poi_ordered_positive  CHECK ("orderedWeightKg" > 0),
  ADD CONSTRAINT poi_received_nonneg   CHECK ("receivedWeightKg" >= 0);

ALTER TABLE "SalesOrderItem"
  ADD CONSTRAINT soi_ordered_positive    CHECK ("orderedWeightKg" > 0),
  ADD CONSTRAINT soi_dispatched_nonneg   CHECK ("dispatchedWeightKg" >= 0);

ALTER TABLE "GRNItem"
  ADD CONSTRAINT grni_weight_positive CHECK ("actualWeightKg" > 0);

ALTER TABLE "DispatchItem"
  ADD CONSTRAINT di_planned_positive CHECK ("plannedWeightKg" > 0),
  ADD CONSTRAINT di_actual_positive  CHECK ("actualWeightKg" IS NULL OR "actualWeightKg" > 0);

ALTER TABLE "ProcessingOutput"
  ADD CONSTRAINT po_weight_positive CHECK ("weightKg" > 0);

ALTER TABLE "ScrapRecord"
  ADD CONSTRAINT scrap_weight_nonneg CHECK ("weightKg" >= 0);

ALTER TABLE "StockTransfer"
  ADD CONSTRAINT transfer_distinct_warehouses CHECK ("fromWarehouseId" <> "toWarehouseId");

-- An E-Way Bill number can be confirmed against a dispatch only once.
CREATE UNIQUE INDEX ewaybill_confirmed_unique
  ON "EWayBill" ("ewbNo") WHERE status = 'CONFIRMED' AND "ewbNo" IS NOT NULL;


-- Immutable ledgers: stock movements and audit logs are append-only.
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only; % is not permitted', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER stock_movement_immutable
  BEFORE UPDATE OR DELETE ON "StockMovement"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TRIGGER audit_log_immutable
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Trigram-free text search helpers
CREATE INDEX IF NOT EXISTS coil_no_lower ON "InventoryCoil" (lower("coilNo"));
