-- CreateEnum
CREATE TYPE "public"."AttributeType" AS ENUM ('TEXT', 'NUMBER', 'SELECT', 'BOOLEAN', 'DATE');

-- CreateEnum
CREATE TYPE "public"."AttributeScope" AS ENUM ('PRODUCT', 'COIL');

-- CreateEnum
CREATE TYPE "public"."ProductForm" AS ENUM ('COIL', 'SLIT_COIL', 'SHEET', 'STRIP', 'TAPE', 'PLATE', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."RecordStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "public"."LocationType" AS ENUM ('ZONE', 'BAY', 'RACK', 'SHELF', 'COIL_SLOT', 'YARD', 'STAGING', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."CoilStatus" AS ENUM ('AVAILABLE', 'RESERVED', 'IN_PROCESSING', 'PARTIALLY_CONSUMED', 'IN_TRANSIT', 'DISPATCHED', 'CONSUMED', 'QUARANTINED', 'QUALITY_HOLD', 'DAMAGED', 'RETURNED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "public"."QualityStatus" AS ENUM ('OK', 'PENDING_INSPECTION', 'HOLD', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."MovementType" AS ENUM ('INWARD', 'OPENING_STOCK', 'OUTWARD', 'RESERVATION', 'RESERVATION_RELEASE', 'TRANSFER_OUT', 'TRANSFER_IN', 'PROCESSING_CONSUMPTION', 'PROCESSING_OUTPUT', 'RETURN_IN', 'RETURN_OUT', 'ADJUSTMENT', 'SCRAP', 'STATUS_CHANGE', 'CORRECTION');

-- CreateEnum
CREATE TYPE "public"."ReservationStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'RELEASED');

-- CreateEnum
CREATE TYPE "public"."POStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."InwardType" AS ENUM ('PURCHASE_RECEIPT', 'DIRECT_INWARD', 'OPENING_STOCK', 'CUSTOMER_RETURN', 'TRANSFER_IN', 'PROCESSED_RECEIPT', 'JOB_WORK_RECEIPT', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."DocStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."SOStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'CONFIRMED', 'PENDING_ALLOCATION', 'PARTIALLY_ALLOCATED', 'ALLOCATED', 'PARTIALLY_DISPATCHED', 'DISPATCHED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."DispatchStatus" AS ENUM ('DRAFT', 'READY', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."EWayBillStatus" AS ENUM ('UPLOADED', 'EXTRACTION_FAILED', 'PENDING_VERIFICATION', 'MATCHED', 'MISMATCHED', 'DUPLICATE', 'CONFIRMED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."ProcessType" AS ENUM ('SLITTING', 'CUT_TO_LENGTH', 'TRIMMING', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."JobStatus" AS ENUM ('DRAFT', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."TransferStatus" AS ENUM ('REQUESTED', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."AdjustmentReason" AS ENUM ('WEIGHT_CORRECTION', 'DAMAGED', 'MISSING', 'SCRAP', 'PHYSICAL_RECONCILIATION', 'QUALITY_CHANGE', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."ReturnType" AS ENUM ('CUSTOMER_RETURN', 'SUPPLIER_RETURN');

-- CreateEnum
CREATE TYPE "public"."ReturnStatus" AS ENUM ('DRAFT', 'RECEIVED', 'INSPECTED', 'DISPATCHED', 'CANCELLED');

-- CreateTable
CREATE TABLE "public"."Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "permissions" TEXT[],
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "lastLoginAt" TIMESTAMP(3),
    "failedLogins" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "sessionVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "public"."NumberSequence" (
    "key" TEXT NOT NULL,
    "next" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NumberSequence_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "public"."Unit" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'WEIGHT',
    "toKgFactor" DECIMAL(14,6),
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Grade" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "standard" TEXT,
    "family" TEXT,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Grade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "parentId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "hsnCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AttributeDefinition" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "dataType" "public"."AttributeType" NOT NULL DEFAULT 'TEXT',
    "unit" TEXT,
    "options" TEXT[],
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttributeDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CategoryAttribute" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "scope" "public"."AttributeScope" NOT NULL DEFAULT 'PRODUCT',
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CategoryAttribute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Product" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "categoryId" TEXT NOT NULL,
    "subcategoryId" TEXT,
    "form" "public"."ProductForm" NOT NULL DEFAULT 'COIL',
    "materialType" TEXT,
    "steelFamily" TEXT,
    "grade" TEXT,
    "standard" TEXT,
    "baseMetal" TEXT,
    "coatingType" TEXT,
    "coatingWeight" TEXT,
    "surfaceFinish" TEXT,
    "thicknessMm" DECIMAL(8,3),
    "widthMm" DECIMAL(9,2),
    "lengthMm" DECIMAL(10,2),
    "innerDiameterMm" DECIMAL(8,2),
    "outerDiameterMm" DECIMAL(8,2),
    "packaging" TEXT,
    "uom" TEXT NOT NULL DEFAULT 'KG',
    "secondaryUom" TEXT,
    "hsnCode" TEXT,
    "barcode" TEXT,
    "preferredSupplierId" TEXT,
    "preferredMillId" TEXT,
    "defaultWarehouseId" TEXT,
    "reorderLevelKg" DECIMAL(14,3),
    "minStockKg" DECIMAL(14,3),
    "maxStockKg" DECIMAL(14,3),
    "standardCostPerKg" DECIMAL(12,2),
    "notes" TEXT,
    "status" "public"."RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProductAttributeValue" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "ProductAttributeValue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Warehouse" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "gstin" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Warehouse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Location" (
    "id" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "parentId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "public"."LocationType" NOT NULL DEFAULT 'BAY',
    "capacityKg" DECIMAL(14,3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Location_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Supplier" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "gstin" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT NOT NULL DEFAULT 'India',
    "contactPerson" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "paymentTerms" TEXT,
    "productsNote" TEXT,
    "notes" TEXT,
    "status" "public"."RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Mill" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "country" TEXT,
    "notes" TEXT,
    "status" "public"."RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Mill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SupplierMill" (
    "supplierId" TEXT NOT NULL,
    "millId" TEXT NOT NULL,

    CONSTRAINT "SupplierMill_pkey" PRIMARY KEY ("supplierId","millId")
);

-- CreateTable
CREATE TABLE "public"."Customer" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "gstin" TEXT,
    "billingAddress" TEXT,
    "state" TEXT,
    "country" TEXT NOT NULL DEFAULT 'India',
    "contactPerson" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "paymentTerms" TEXT,
    "notes" TEXT,
    "status" "public"."RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CustomerAddress" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "gstin" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CustomerAddress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."InventoryCoil" (
    "id" TEXT NOT NULL,
    "coilNo" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "grade" TEXT,
    "thicknessMm" DECIMAL(8,3),
    "widthMm" DECIMAL(9,2),
    "lengthMm" DECIMAL(10,2),
    "coating" TEXT,
    "surfaceFinish" TEXT,
    "innerDiameterMm" DECIMAL(8,2),
    "outerDiameterMm" DECIMAL(8,2),
    "pieces" INTEGER,
    "originalWeightKg" DECIMAL(14,3) NOT NULL,
    "currentWeightKg" DECIMAL(14,3) NOT NULL,
    "reservedWeightKg" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "status" "public"."CoilStatus" NOT NULL DEFAULT 'AVAILABLE',
    "qualityStatus" "public"."QualityStatus" NOT NULL DEFAULT 'OK',
    "warehouseId" TEXT NOT NULL,
    "locationId" TEXT,
    "supplierId" TEXT,
    "millId" TEXT,
    "purchaseOrderId" TEXT,
    "grnItemId" TEXT,
    "supplierInvoiceNo" TEXT,
    "supplierCoilNo" TEXT,
    "heatNo" TEXT,
    "batchNo" TEXT,
    "lotNo" TEXT,
    "parentCoilId" TEXT,
    "sourceJobId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "costPerKg" DECIMAL(12,2),
    "isOpeningStock" BOOLEAN NOT NULL DEFAULT false,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "remarks" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryCoil_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CoilAttributeValue" (
    "id" TEXT NOT NULL,
    "coilId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "CoilAttributeValue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."StockMovement" (
    "id" TEXT NOT NULL,
    "seq" BIGSERIAL NOT NULL,
    "type" "public"."MovementType" NOT NULL,
    "coilId" TEXT,
    "productId" TEXT,
    "warehouseId" TEXT,
    "locationId" TEXT,
    "quantityKg" DECIMAL(14,3) NOT NULL,
    "beforeWeightKg" DECIMAL(14,3),
    "afterWeightKg" DECIMAL(14,3),
    "beforeReservedKg" DECIMAL(14,3),
    "afterReservedKg" DECIMAL(14,3),
    "beforeStatus" TEXT,
    "afterStatus" TEXT,
    "refType" TEXT,
    "refId" TEXT,
    "refNo" TEXT,
    "documentRef" TEXT,
    "notes" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."StockReservation" (
    "id" TEXT NOT NULL,
    "coilId" TEXT NOT NULL,
    "salesOrderId" TEXT NOT NULL,
    "salesOrderItemId" TEXT,
    "weightKg" DECIMAL(14,3) NOT NULL,
    "status" "public"."ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "reservedById" TEXT,
    "reservedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),
    "releasedById" TEXT,
    "releaseReason" TEXT,

    CONSTRAINT "StockReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PurchaseOrder" (
    "id" TEXT NOT NULL,
    "poNo" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "orderDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedDate" TIMESTAMP(3),
    "warehouseId" TEXT,
    "status" "public"."POStatus" NOT NULL DEFAULT 'DRAFT',
    "supplierRef" TEXT,
    "remarks" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "grade" TEXT,
    "thicknessMm" DECIMAL(8,3),
    "widthMm" DECIMAL(9,2),
    "lengthMm" DECIMAL(10,2),
    "coating" TEXT,
    "quantityCoils" INTEGER,
    "orderedWeightKg" DECIMAL(14,3) NOT NULL,
    "receivedWeightKg" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "ratePerKg" DECIMAL(12,2),
    "tolerancePct" DECIMAL(5,2) NOT NULL DEFAULT 5,
    "remarks" TEXT,

    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GRN" (
    "id" TEXT NOT NULL,
    "grnNo" TEXT NOT NULL,
    "inwardType" "public"."InwardType" NOT NULL DEFAULT 'PURCHASE_RECEIPT',
    "status" "public"."DocStatus" NOT NULL DEFAULT 'DRAFT',
    "supplierId" TEXT,
    "purchaseOrderId" TEXT,
    "warehouseId" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "invoiceNo" TEXT,
    "invoiceDate" TIMESTAMP(3),
    "challanNo" TEXT,
    "vehicleNo" TEXT,
    "transporter" TEXT,
    "ewayBillNo" TEXT,
    "remarks" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "confirmedById" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GRN_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GRNItem" (
    "id" TEXT NOT NULL,
    "grnId" TEXT NOT NULL,
    "purchaseOrderItemId" TEXT,
    "productId" TEXT NOT NULL,
    "coilNo" TEXT,
    "supplierCoilNo" TEXT,
    "millId" TEXT,
    "heatNo" TEXT,
    "batchNo" TEXT,
    "grade" TEXT,
    "thicknessMm" DECIMAL(8,3),
    "widthMm" DECIMAL(9,2),
    "lengthMm" DECIMAL(10,2),
    "coating" TEXT,
    "pieces" INTEGER,
    "invoiceWeightKg" DECIMAL(14,3),
    "actualWeightKg" DECIMAL(14,3) NOT NULL,
    "costPerKg" DECIMAL(12,2),
    "locationId" TEXT,
    "qualityStatus" "public"."QualityStatus" NOT NULL DEFAULT 'OK',
    "remarks" TEXT,

    CONSTRAINT "GRNItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SalesOrder" (
    "id" TEXT NOT NULL,
    "soNo" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "customerGstin" TEXT,
    "orderDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "customerPoNo" TEXT,
    "warehouseId" TEXT,
    "deliveryAddress" TEXT,
    "deliveryNotes" TEXT,
    "expectedDispatch" TIMESTAMP(3),
    "status" "public"."SOStatus" NOT NULL DEFAULT 'DRAFT',
    "remarks" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SalesOrderItem" (
    "id" TEXT NOT NULL,
    "salesOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "grade" TEXT,
    "thicknessMm" DECIMAL(8,3),
    "widthMm" DECIMAL(9,2),
    "lengthMm" DECIMAL(10,2),
    "coating" TEXT,
    "orderedWeightKg" DECIMAL(14,3) NOT NULL,
    "dispatchedWeightKg" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "ratePerKg" DECIMAL(12,2),
    "tolerancePct" DECIMAL(5,2) NOT NULL DEFAULT 5,
    "remarks" TEXT,

    CONSTRAINT "SalesOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Invoice" (
    "id" TEXT NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "invoiceDate" TIMESTAMP(3) NOT NULL,
    "customerId" TEXT,
    "salesOrderId" TEXT,
    "taxableValue" DECIMAL(14,2),
    "totalValue" DECIMAL(14,2),
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Dispatch" (
    "id" TEXT NOT NULL,
    "dispatchNo" TEXT NOT NULL,
    "salesOrderId" TEXT,
    "customerId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "status" "public"."DispatchStatus" NOT NULL DEFAULT 'DRAFT',
    "dispatchDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vehicleNo" TEXT,
    "transporter" TEXT,
    "lrNo" TEXT,
    "challanNo" TEXT,
    "invoiceId" TEXT,
    "invoiceNo" TEXT,
    "invoiceDate" TIMESTAMP(3),
    "deliveryAddress" TEXT,
    "ewayBillId" TEXT,
    "remarks" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "confirmedById" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dispatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DispatchItem" (
    "id" TEXT NOT NULL,
    "dispatchId" TEXT NOT NULL,
    "coilId" TEXT NOT NULL,
    "salesOrderItemId" TEXT,
    "plannedWeightKg" DECIMAL(14,3) NOT NULL,
    "actualWeightKg" DECIMAL(14,3),
    "remarks" TEXT,

    CONSTRAINT "DispatchItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EWayBill" (
    "id" TEXT NOT NULL,
    "ewbNo" TEXT,
    "status" "public"."EWayBillStatus" NOT NULL DEFAULT 'UPLOADED',
    "ewbDate" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "fromGstin" TEXT,
    "fromName" TEXT,
    "toGstin" TEXT,
    "toName" TEXT,
    "invoiceNo" TEXT,
    "invoiceDate" TIMESTAMP(3),
    "challanNo" TEXT,
    "transporterName" TEXT,
    "transporterId" TEXT,
    "vehicleNo" TEXT,
    "totalValue" DECIMAL(14,2),
    "totalQuantity" DECIMAL(14,3),
    "quantityUnit" TEXT,
    "extractionMethod" TEXT,
    "extractionConfidence" DECIMAL(5,2),
    "fieldConfidence" JSONB,
    "extractedData" JSONB,
    "rawText" TEXT,
    "validationIssues" JSONB,
    "matchScore" DECIMAL(5,2),
    "salesOrderId" TEXT,
    "duplicateOfId" TEXT,
    "documentId" TEXT,
    "uploadedById" TEXT,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectedReason" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EWayBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EWayBillItem" (
    "id" TEXT NOT NULL,
    "eWayBillId" TEXT NOT NULL,
    "lineNo" INTEGER NOT NULL,
    "hsnCode" TEXT,
    "description" TEXT,
    "quantity" DECIMAL(14,3),
    "unit" TEXT,
    "taxableValue" DECIMAL(14,2),
    "taxRate" TEXT,
    "matchedSoItemId" TEXT,
    "matchStatus" TEXT,
    "matchNotes" TEXT,

    CONSTRAINT "EWayBillItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProcessingJob" (
    "id" TEXT NOT NULL,
    "jobNo" TEXT NOT NULL,
    "processType" "public"."ProcessType" NOT NULL,
    "status" "public"."JobStatus" NOT NULL DEFAULT 'DRAFT',
    "warehouseId" TEXT NOT NULL,
    "machine" TEXT,
    "operator" TEXT,
    "plannedDate" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "plan" JSONB,
    "salesOrderId" TEXT,
    "remarks" TEXT,
    "lossKg" DECIMAL(14,3),
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "completedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessingJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProcessingInput" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "coilId" TEXT NOT NULL,
    "plannedWeightKg" DECIMAL(14,3) NOT NULL,
    "consumedWeightKg" DECIMAL(14,3),
    "weightBeforeKg" DECIMAL(14,3),

    CONSTRAINT "ProcessingInput_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProcessingOutput" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "coilId" TEXT,
    "productId" TEXT,
    "thicknessMm" DECIMAL(8,3),
    "widthMm" DECIMAL(9,2),
    "lengthMm" DECIMAL(10,2),
    "pieces" INTEGER,
    "weightKg" DECIMAL(14,3) NOT NULL,
    "locationId" TEXT,
    "isResidual" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ProcessingOutput_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ScrapRecord" (
    "id" TEXT NOT NULL,
    "jobId" TEXT,
    "coilId" TEXT,
    "scrapType" TEXT NOT NULL,
    "weightKg" DECIMAL(14,3) NOT NULL,
    "warehouseId" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScrapRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."StockTransfer" (
    "id" TEXT NOT NULL,
    "transferNo" TEXT NOT NULL,
    "fromWarehouseId" TEXT NOT NULL,
    "toWarehouseId" TEXT NOT NULL,
    "status" "public"."TransferStatus" NOT NULL DEFAULT 'REQUESTED',
    "vehicleNo" TEXT,
    "remarks" TEXT,
    "requestedById" TEXT,
    "dispatchedById" TEXT,
    "dispatchedAt" TIMESTAMP(3),
    "receivedById" TEXT,
    "receivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."StockTransferItem" (
    "id" TEXT NOT NULL,
    "transferId" TEXT NOT NULL,
    "coilId" TEXT NOT NULL,
    "weightKg" DECIMAL(14,3) NOT NULL,
    "fromLocationId" TEXT,
    "toLocationId" TEXT,
    "statusBefore" "public"."CoilStatus",

    CONSTRAINT "StockTransferItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."StockAdjustment" (
    "id" TEXT NOT NULL,
    "adjustmentNo" TEXT NOT NULL,
    "coilId" TEXT NOT NULL,
    "reason" "public"."AdjustmentReason" NOT NULL,
    "reasonNote" TEXT NOT NULL,
    "oldWeightKg" DECIMAL(14,3) NOT NULL,
    "newWeightKg" DECIMAL(14,3) NOT NULL,
    "oldStatus" "public"."CoilStatus" NOT NULL,
    "newStatus" "public"."CoilStatus",
    "status" "public"."ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT NOT NULL,
    "approvedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Return" (
    "id" TEXT NOT NULL,
    "returnNo" TEXT NOT NULL,
    "type" "public"."ReturnType" NOT NULL,
    "status" "public"."ReturnStatus" NOT NULL DEFAULT 'DRAFT',
    "customerId" TEXT,
    "supplierId" TEXT,
    "dispatchId" TEXT,
    "reason" TEXT NOT NULL,
    "vehicleNo" TEXT,
    "documentRef" TEXT,
    "remarks" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Return_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ReturnItem" (
    "id" TEXT NOT NULL,
    "returnId" TEXT NOT NULL,
    "coilId" TEXT NOT NULL,
    "weightKg" DECIMAL(14,3) NOT NULL,
    "condition" TEXT,
    "inspectionNote" TEXT,

    CONSTRAINT "ReturnItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Document" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "docType" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "title" TEXT,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "link" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AuditLog" (
    "id" TEXT NOT NULL,
    "seq" BIGSERIAL NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "summary" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ImportBatch" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "okCount" INTEGER NOT NULL,
    "errorCount" INTEGER NOT NULL,
    "errors" JSONB,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "public"."Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Unit_code_key" ON "public"."Unit"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Grade_code_standard_key" ON "public"."Grade"("code", "standard");

-- CreateIndex
CREATE UNIQUE INDEX "Category_code_key" ON "public"."Category"("code");

-- CreateIndex
CREATE INDEX "Category_parentId_idx" ON "public"."Category"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "AttributeDefinition_code_key" ON "public"."AttributeDefinition"("code");

-- CreateIndex
CREATE UNIQUE INDEX "CategoryAttribute_categoryId_attributeId_key" ON "public"."CategoryAttribute"("categoryId", "attributeId");

-- CreateIndex
CREATE UNIQUE INDEX "Product_sku_key" ON "public"."Product"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "Product_barcode_key" ON "public"."Product"("barcode");

-- CreateIndex
CREATE INDEX "Product_categoryId_idx" ON "public"."Product"("categoryId");

-- CreateIndex
CREATE INDEX "Product_subcategoryId_idx" ON "public"."Product"("subcategoryId");

-- CreateIndex
CREATE INDEX "Product_grade_idx" ON "public"."Product"("grade");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAttributeValue_productId_attributeId_key" ON "public"."ProductAttributeValue"("productId", "attributeId");

-- CreateIndex
CREATE UNIQUE INDEX "Warehouse_code_key" ON "public"."Warehouse"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Location_warehouseId_code_key" ON "public"."Location"("warehouseId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_code_key" ON "public"."Supplier"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Mill_code_key" ON "public"."Mill"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_code_key" ON "public"."Customer"("code");

-- CreateIndex
CREATE INDEX "Customer_gstin_idx" ON "public"."Customer"("gstin");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryCoil_coilNo_key" ON "public"."InventoryCoil"("coilNo");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryCoil_grnItemId_key" ON "public"."InventoryCoil"("grnItemId");

-- CreateIndex
CREATE INDEX "InventoryCoil_productId_idx" ON "public"."InventoryCoil"("productId");

-- CreateIndex
CREATE INDEX "InventoryCoil_warehouseId_status_idx" ON "public"."InventoryCoil"("warehouseId", "status");

-- CreateIndex
CREATE INDEX "InventoryCoil_status_idx" ON "public"."InventoryCoil"("status");

-- CreateIndex
CREATE INDEX "InventoryCoil_grade_idx" ON "public"."InventoryCoil"("grade");

-- CreateIndex
CREATE INDEX "InventoryCoil_thicknessMm_widthMm_idx" ON "public"."InventoryCoil"("thicknessMm", "widthMm");

-- CreateIndex
CREATE INDEX "InventoryCoil_parentCoilId_idx" ON "public"."InventoryCoil"("parentCoilId");

-- CreateIndex
CREATE INDEX "InventoryCoil_receivedAt_idx" ON "public"."InventoryCoil"("receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CoilAttributeValue_coilId_attributeId_key" ON "public"."CoilAttributeValue"("coilId", "attributeId");

-- CreateIndex
CREATE UNIQUE INDEX "StockMovement_seq_key" ON "public"."StockMovement"("seq");

-- CreateIndex
CREATE INDEX "StockMovement_coilId_createdAt_idx" ON "public"."StockMovement"("coilId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_type_createdAt_idx" ON "public"."StockMovement"("type", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_warehouseId_createdAt_idx" ON "public"."StockMovement"("warehouseId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_refType_refId_idx" ON "public"."StockMovement"("refType", "refId");

-- CreateIndex
CREATE INDEX "StockMovement_createdAt_idx" ON "public"."StockMovement"("createdAt");

-- CreateIndex
CREATE INDEX "StockReservation_coilId_status_idx" ON "public"."StockReservation"("coilId", "status");

-- CreateIndex
CREATE INDEX "StockReservation_salesOrderId_status_idx" ON "public"."StockReservation"("salesOrderId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrder_poNo_key" ON "public"."PurchaseOrder"("poNo");

-- CreateIndex
CREATE UNIQUE INDEX "GRN_grnNo_key" ON "public"."GRN"("grnNo");

-- CreateIndex
CREATE INDEX "GRN_supplierId_idx" ON "public"."GRN"("supplierId");

-- CreateIndex
CREATE INDEX "GRN_receivedAt_idx" ON "public"."GRN"("receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SalesOrder_soNo_key" ON "public"."SalesOrder"("soNo");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_invoiceNo_key" ON "public"."Invoice"("invoiceNo");

-- CreateIndex
CREATE UNIQUE INDEX "Dispatch_dispatchNo_key" ON "public"."Dispatch"("dispatchNo");

-- CreateIndex
CREATE UNIQUE INDEX "Dispatch_ewayBillId_key" ON "public"."Dispatch"("ewayBillId");

-- CreateIndex
CREATE INDEX "Dispatch_customerId_idx" ON "public"."Dispatch"("customerId");

-- CreateIndex
CREATE INDEX "Dispatch_status_idx" ON "public"."Dispatch"("status");

-- CreateIndex
CREATE UNIQUE INDEX "DispatchItem_dispatchId_coilId_key" ON "public"."DispatchItem"("dispatchId", "coilId");

-- CreateIndex
CREATE INDEX "EWayBill_ewbNo_idx" ON "public"."EWayBill"("ewbNo");

-- CreateIndex
CREATE INDEX "EWayBill_status_idx" ON "public"."EWayBill"("status");

-- CreateIndex
CREATE INDEX "EWayBill_invoiceNo_idx" ON "public"."EWayBill"("invoiceNo");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessingJob_jobNo_key" ON "public"."ProcessingJob"("jobNo");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessingInput_jobId_coilId_key" ON "public"."ProcessingInput"("jobId", "coilId");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessingOutput_coilId_key" ON "public"."ProcessingOutput"("coilId");

-- CreateIndex
CREATE UNIQUE INDEX "StockTransfer_transferNo_key" ON "public"."StockTransfer"("transferNo");

-- CreateIndex
CREATE UNIQUE INDEX "StockTransferItem_transferId_coilId_key" ON "public"."StockTransferItem"("transferId", "coilId");

-- CreateIndex
CREATE UNIQUE INDEX "StockAdjustment_adjustmentNo_key" ON "public"."StockAdjustment"("adjustmentNo");

-- CreateIndex
CREATE UNIQUE INDEX "Return_returnNo_key" ON "public"."Return"("returnNo");

-- CreateIndex
CREATE UNIQUE INDEX "Document_storageKey_key" ON "public"."Document"("storageKey");

-- CreateIndex
CREATE INDEX "Document_entityType_entityId_idx" ON "public"."Document"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "Document_sha256_idx" ON "public"."Document"("sha256");

-- CreateIndex
CREATE UNIQUE INDEX "AuditLog_seq_key" ON "public"."AuditLog"("seq");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "public"."AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "public"."AuditLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "public"."AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "public"."User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "public"."Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "public"."Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CategoryAttribute" ADD CONSTRAINT "CategoryAttribute_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "public"."Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CategoryAttribute" ADD CONSTRAINT "CategoryAttribute_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "public"."AttributeDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "public"."Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Product" ADD CONSTRAINT "Product_subcategoryId_fkey" FOREIGN KEY ("subcategoryId") REFERENCES "public"."Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Product" ADD CONSTRAINT "Product_preferredSupplierId_fkey" FOREIGN KEY ("preferredSupplierId") REFERENCES "public"."Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Product" ADD CONSTRAINT "Product_preferredMillId_fkey" FOREIGN KEY ("preferredMillId") REFERENCES "public"."Mill"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Product" ADD CONSTRAINT "Product_defaultWarehouseId_fkey" FOREIGN KEY ("defaultWarehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProductAttributeValue" ADD CONSTRAINT "ProductAttributeValue_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProductAttributeValue" ADD CONSTRAINT "ProductAttributeValue_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "public"."AttributeDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Location" ADD CONSTRAINT "Location_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Location" ADD CONSTRAINT "Location_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "public"."Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SupplierMill" ADD CONSTRAINT "SupplierMill_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "public"."Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SupplierMill" ADD CONSTRAINT "SupplierMill_millId_fkey" FOREIGN KEY ("millId") REFERENCES "public"."Mill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CustomerAddress" ADD CONSTRAINT "CustomerAddress_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InventoryCoil" ADD CONSTRAINT "InventoryCoil_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InventoryCoil" ADD CONSTRAINT "InventoryCoil_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InventoryCoil" ADD CONSTRAINT "InventoryCoil_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "public"."Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InventoryCoil" ADD CONSTRAINT "InventoryCoil_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "public"."Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InventoryCoil" ADD CONSTRAINT "InventoryCoil_millId_fkey" FOREIGN KEY ("millId") REFERENCES "public"."Mill"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InventoryCoil" ADD CONSTRAINT "InventoryCoil_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "public"."PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InventoryCoil" ADD CONSTRAINT "InventoryCoil_grnItemId_fkey" FOREIGN KEY ("grnItemId") REFERENCES "public"."GRNItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InventoryCoil" ADD CONSTRAINT "InventoryCoil_parentCoilId_fkey" FOREIGN KEY ("parentCoilId") REFERENCES "public"."InventoryCoil"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InventoryCoil" ADD CONSTRAINT "InventoryCoil_sourceJobId_fkey" FOREIGN KEY ("sourceJobId") REFERENCES "public"."ProcessingJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CoilAttributeValue" ADD CONSTRAINT "CoilAttributeValue_coilId_fkey" FOREIGN KEY ("coilId") REFERENCES "public"."InventoryCoil"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CoilAttributeValue" ADD CONSTRAINT "CoilAttributeValue_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "public"."AttributeDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockMovement" ADD CONSTRAINT "StockMovement_coilId_fkey" FOREIGN KEY ("coilId") REFERENCES "public"."InventoryCoil"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockMovement" ADD CONSTRAINT "StockMovement_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockMovement" ADD CONSTRAINT "StockMovement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockReservation" ADD CONSTRAINT "StockReservation_coilId_fkey" FOREIGN KEY ("coilId") REFERENCES "public"."InventoryCoil"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockReservation" ADD CONSTRAINT "StockReservation_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "public"."SalesOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockReservation" ADD CONSTRAINT "StockReservation_salesOrderItemId_fkey" FOREIGN KEY ("salesOrderItemId") REFERENCES "public"."SalesOrderItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "public"."Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "public"."PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GRN" ADD CONSTRAINT "GRN_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "public"."Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GRN" ADD CONSTRAINT "GRN_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "public"."PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GRN" ADD CONSTRAINT "GRN_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GRNItem" ADD CONSTRAINT "GRNItem_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "public"."GRN"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GRNItem" ADD CONSTRAINT "GRNItem_purchaseOrderItemId_fkey" FOREIGN KEY ("purchaseOrderItemId") REFERENCES "public"."PurchaseOrderItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GRNItem" ADD CONSTRAINT "GRNItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalesOrder" ADD CONSTRAINT "SalesOrder_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalesOrder" ADD CONSTRAINT "SalesOrder_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalesOrderItem" ADD CONSTRAINT "SalesOrderItem_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "public"."SalesOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalesOrderItem" ADD CONSTRAINT "SalesOrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Invoice" ADD CONSTRAINT "Invoice_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Invoice" ADD CONSTRAINT "Invoice_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "public"."SalesOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Dispatch" ADD CONSTRAINT "Dispatch_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "public"."SalesOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Dispatch" ADD CONSTRAINT "Dispatch_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Dispatch" ADD CONSTRAINT "Dispatch_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Dispatch" ADD CONSTRAINT "Dispatch_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "public"."Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Dispatch" ADD CONSTRAINT "Dispatch_ewayBillId_fkey" FOREIGN KEY ("ewayBillId") REFERENCES "public"."EWayBill"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DispatchItem" ADD CONSTRAINT "DispatchItem_dispatchId_fkey" FOREIGN KEY ("dispatchId") REFERENCES "public"."Dispatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DispatchItem" ADD CONSTRAINT "DispatchItem_coilId_fkey" FOREIGN KEY ("coilId") REFERENCES "public"."InventoryCoil"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DispatchItem" ADD CONSTRAINT "DispatchItem_salesOrderItemId_fkey" FOREIGN KEY ("salesOrderItemId") REFERENCES "public"."SalesOrderItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EWayBill" ADD CONSTRAINT "EWayBill_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "public"."SalesOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EWayBillItem" ADD CONSTRAINT "EWayBillItem_eWayBillId_fkey" FOREIGN KEY ("eWayBillId") REFERENCES "public"."EWayBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProcessingJob" ADD CONSTRAINT "ProcessingJob_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProcessingInput" ADD CONSTRAINT "ProcessingInput_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "public"."ProcessingJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProcessingInput" ADD CONSTRAINT "ProcessingInput_coilId_fkey" FOREIGN KEY ("coilId") REFERENCES "public"."InventoryCoil"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProcessingOutput" ADD CONSTRAINT "ProcessingOutput_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "public"."ProcessingJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProcessingOutput" ADD CONSTRAINT "ProcessingOutput_coilId_fkey" FOREIGN KEY ("coilId") REFERENCES "public"."InventoryCoil"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ScrapRecord" ADD CONSTRAINT "ScrapRecord_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "public"."ProcessingJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockTransfer" ADD CONSTRAINT "StockTransfer_fromWarehouseId_fkey" FOREIGN KEY ("fromWarehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockTransfer" ADD CONSTRAINT "StockTransfer_toWarehouseId_fkey" FOREIGN KEY ("toWarehouseId") REFERENCES "public"."Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockTransferItem" ADD CONSTRAINT "StockTransferItem_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "public"."StockTransfer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockTransferItem" ADD CONSTRAINT "StockTransferItem_coilId_fkey" FOREIGN KEY ("coilId") REFERENCES "public"."InventoryCoil"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StockAdjustment" ADD CONSTRAINT "StockAdjustment_coilId_fkey" FOREIGN KEY ("coilId") REFERENCES "public"."InventoryCoil"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Return" ADD CONSTRAINT "Return_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Return" ADD CONSTRAINT "Return_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "public"."Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReturnItem" ADD CONSTRAINT "ReturnItem_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "public"."Return"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReturnItem" ADD CONSTRAINT "ReturnItem_coilId_fkey" FOREIGN KEY ("coilId") REFERENCES "public"."InventoryCoil"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
