export type NavItem = { label: string; href: string; perm: string };
export type NavGroup = { label: string; icon: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  { label: "Dashboard", icon: "home", items: [{ label: "Dashboard", href: "/", perm: "dashboard.view" }] },
  {
    label: "Inventory",
    icon: "boxes",
    items: [
      { label: "All Inventory", href: "/inventory", perm: "inventory.view" },
      { label: "Coil Registry", href: "/inventory/coils", perm: "inventory.view" },
      { label: "Products", href: "/inventory/products", perm: "products.view" },
      { label: "Categories", href: "/inventory/categories", perm: "products.view" },
      { label: "Stock by Warehouse", href: "/inventory/warehouses", perm: "inventory.view" },
      { label: "Stock Reservations", href: "/inventory/reservations", perm: "inventory.view" },
      { label: "Stock Aging", href: "/inventory/aging", perm: "inventory.view" },
      { label: "Stock Adjustments", href: "/inventory/adjustments", perm: "inventory.view" },
      { label: "Inventory History", href: "/inventory/history", perm: "inventory.view" },
    ],
  },
  {
    label: "Operations",
    icon: "truck",
    items: [
      { label: "Inward", href: "/operations/inward", perm: "inward.view" },
      { label: "Goods Receipt Notes", href: "/operations/grn", perm: "inward.view" },
      { label: "Outward", href: "/operations/outward", perm: "dispatch.view" },
      { label: "Dispatches", href: "/operations/dispatches", perm: "dispatch.view" },
      { label: "E-Way Bills", href: "/operations/eway-bills", perm: "ewaybill.view" },
      { label: "Processing", href: "/operations/processing", perm: "processing.view" },
      { label: "Stock Transfers", href: "/operations/transfers", perm: "transfers.view" },
      { label: "Returns", href: "/operations/returns", perm: "returns.view" },
    ],
  },
  {
    label: "Orders",
    icon: "clipboard",
    items: [
      { label: "Purchase Orders", href: "/orders/purchase", perm: "purchase.view" },
      { label: "Sales Orders", href: "/orders/sales", perm: "sales.view" },
      { label: "Pending Orders", href: "/orders/pending", perm: "sales.view" },
      { label: "Order History", href: "/orders/history", perm: "sales.view" },
    ],
  },
  {
    label: "Company Database",
    icon: "building",
    items: [
      { label: "Customers", href: "/company/customers", perm: "parties.view" },
      { label: "Suppliers", href: "/company/suppliers", perm: "parties.view" },
      { label: "Mills / Manufacturers", href: "/company/mills", perm: "parties.view" },
      { label: "Warehouses", href: "/company/warehouses", perm: "inventory.view" },
      { label: "Locations", href: "/company/locations", perm: "inventory.view" },
    ],
  },
  { label: "Reports", icon: "chart", items: [{ label: "Reports", href: "/reports", perm: "reports.view" }] },
  {
    label: "Administration",
    icon: "settings",
    items: [
      { label: "Admin Dashboard", href: "/admin", perm: "admin.settings" },
      { label: "Users", href: "/admin/users", perm: "admin.users" },
      { label: "Roles & Permissions", href: "/admin/roles", perm: "admin.roles" },
      { label: "Product Configuration", href: "/admin/product-config", perm: "products.manage" },
      { label: "Category Configuration", href: "/admin/categories", perm: "products.manage" },
      { label: "Warehouse Configuration", href: "/company/warehouses", perm: "warehouses.manage" },
      { label: "Units", href: "/admin/units", perm: "admin.settings" },
      { label: "Document Settings", href: "/admin/documents", perm: "admin.settings" },
      { label: "Import & Opening Stock", href: "/admin/import", perm: "admin.import" },
      { label: "System Settings", href: "/admin/settings", perm: "admin.settings" },
      { label: "Audit Logs", href: "/admin/audit", perm: "audit.view" },
    ],
  },
];
