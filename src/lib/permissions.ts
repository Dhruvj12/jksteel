// Permission catalogue. Roles store arrays of these keys (configurable in Admin → Roles).

export const PERMISSION_GROUPS: { module: string; permissions: { key: string; label: string }[] }[] = [
  { module: "Dashboard", permissions: [{ key: "dashboard.view", label: "View dashboard" }] },
  {
    module: "Inventory",
    permissions: [
      { key: "inventory.view", label: "View inventory & coils" },
      { key: "inventory.edit", label: "Edit coil details, locations, quality status" },
      { key: "inventory.cost", label: "View cost & valuation" },
      { key: "reservations.manage", label: "Create / release reservations" },
      { key: "adjustments.create", label: "Request stock adjustments" },
      { key: "adjustments.approve", label: "Approve stock adjustments" },
    ],
  },
  {
    module: "Products",
    permissions: [
      { key: "products.view", label: "View products & categories" },
      { key: "products.manage", label: "Create / edit / archive products, categories, attributes, grades" },
    ],
  },
  {
    module: "Inward & Purchasing",
    permissions: [
      { key: "inward.view", label: "View GRNs" },
      { key: "inward.create", label: "Create / edit draft GRNs" },
      { key: "inward.confirm", label: "Confirm GRNs (adds stock)" },
      { key: "purchase.view", label: "View purchase orders" },
      { key: "purchase.manage", label: "Create / edit purchase orders" },
      { key: "purchase.approve", label: "Approve purchase orders" },
    ],
  },
  {
    module: "Sales & Outward",
    permissions: [
      { key: "sales.view", label: "View sales orders" },
      { key: "sales.manage", label: "Create / edit sales orders" },
      { key: "sales.approve", label: "Approve / confirm sales orders" },
      { key: "dispatch.view", label: "View dispatches" },
      { key: "dispatch.create", label: "Create / edit dispatches" },
      { key: "dispatch.confirm", label: "Confirm dispatch & deduct stock" },
      { key: "ewaybill.view", label: "View E-Way Bills" },
      { key: "ewaybill.upload", label: "Upload E-Way Bills" },
      { key: "ewaybill.verify", label: "Verify / match / reject E-Way Bills" },
      { key: "returns.view", label: "View returns" },
      { key: "returns.manage", label: "Create / inspect returns" },
    ],
  },
  {
    module: "Processing & Transfers",
    permissions: [
      { key: "processing.view", label: "View processing jobs" },
      { key: "processing.manage", label: "Create / start processing jobs" },
      { key: "processing.complete", label: "Complete processing (consumes stock)" },
      { key: "transfers.view", label: "View stock transfers" },
      { key: "transfers.manage", label: "Create / dispatch / receive transfers" },
    ],
  },
  {
    module: "Company database",
    permissions: [
      { key: "parties.view", label: "View customers, suppliers, mills" },
      { key: "parties.manage", label: "Create / edit customers, suppliers, mills" },
      { key: "warehouses.manage", label: "Configure warehouses & locations" },
      { key: "documents.view", label: "View & download documents" },
      { key: "documents.upload", label: "Upload documents" },
    ],
  },
  {
    module: "Reports",
    permissions: [
      { key: "reports.view", label: "View reports" },
      { key: "reports.export", label: "Export CSV / Excel" },
    ],
  },
  {
    module: "Administration",
    permissions: [
      { key: "admin.users", label: "Manage users" },
      { key: "admin.roles", label: "Manage roles & permissions" },
      { key: "admin.settings", label: "System settings, numbering, units" },
      { key: "admin.import", label: "Import data & opening stock" },
      { key: "audit.view", label: "View audit logs" },
    ],
  },
];

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));
export type Permission = string;

const VIEW_ALL = ALL_PERMISSIONS.filter((p) => p.endsWith(".view")).filter((p) => p !== "audit.view");

export const DEFAULT_ROLES: { name: string; description: string; permissions: string[] }[] = [
  { name: "Super Admin", description: "Full access to everything", permissions: ALL_PERMISSIONS },
  {
    name: "Inventory Administrator",
    description: "Owns inventory accuracy, products, adjustments and opening stock",
    permissions: [
      ...VIEW_ALL, "inventory.edit", "inventory.cost", "reservations.manage", "adjustments.create", "adjustments.approve",
      "products.manage", "warehouses.manage", "inward.create", "inward.confirm", "transfers.manage", "documents.upload",
      "reports.export", "admin.import", "audit.view",
    ],
  },
  {
    name: "Warehouse Manager",
    description: "Receives, stores, moves and dispatches material",
    permissions: [
      ...VIEW_ALL, "inventory.edit", "adjustments.create", "inward.create", "inward.confirm", "dispatch.create",
      "dispatch.confirm", "ewaybill.upload", "ewaybill.verify", "transfers.manage", "returns.manage", "documents.upload",
      "reports.export",
    ],
  },
  {
    name: "Procurement",
    description: "Purchase orders and supplier management",
    permissions: [...VIEW_ALL, "purchase.manage", "purchase.approve", "inward.create", "parties.manage", "documents.upload", "inventory.cost", "reports.export"],
  },
  {
    name: "Sales",
    description: "Sales orders, customers and reservations",
    permissions: [...VIEW_ALL, "sales.manage", "reservations.manage", "parties.manage", "documents.upload", "reports.export"],
  },
  {
    name: "Dispatch",
    description: "Dispatch preparation, E-Way Bills and confirmation",
    permissions: [...VIEW_ALL, "dispatch.create", "dispatch.confirm", "ewaybill.upload", "ewaybill.verify", "reservations.manage", "documents.upload"],
  },
  {
    name: "Processing Manager",
    description: "Slitting, cut-to-length and other processing jobs",
    permissions: [...VIEW_ALL, "processing.manage", "processing.complete", "inventory.edit", "adjustments.create", "documents.upload"],
  },
  {
    name: "Accounts",
    description: "Valuation, invoices and reports",
    permissions: [...VIEW_ALL, "inventory.cost", "sales.approve", "purchase.approve", "reports.export", "audit.view"],
  },
  { name: "Viewer", description: "Read-only access", permissions: VIEW_ALL },
];
