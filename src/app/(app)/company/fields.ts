import type { FieldDef } from "@/components/client/entity-form";

const STATUS: FieldDef = { name: "status", label: "Status", type: "select", required: true, options: [{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }, { value: "ARCHIVED", label: "Archived" }] };

export const CUSTOMER_FIELDS: FieldDef[] = [
  { name: "name", label: "Company name", required: true, span: 2 },
  { name: "code", label: "Code", hint: "Leave blank to auto-generate" },
  { name: "gstin", label: "GSTIN", hint: "Checked automatically; used to verify E-Way Bills" },
  { name: "state", label: "State" },
  { name: "paymentTerms", label: "Payment terms", placeholder: "e.g. 30 days" },
  { name: "contactPerson", label: "Contact person" },
  { name: "phone", label: "Phone" },
  { name: "email", label: "Email", type: "email" },
  STATUS,
  { name: "billingAddress", label: "Billing address", type: "textarea", span: 3 },
  { name: "notes", label: "Notes", type: "textarea", span: 3 },
];

export const SUPPLIER_FIELDS: FieldDef[] = [
  { name: "name", label: "Company name", required: true, span: 2 },
  { name: "code", label: "Code", hint: "Leave blank to auto-generate" },
  { name: "gstin", label: "GSTIN" },
  { name: "city", label: "City" },
  { name: "state", label: "State" },
  { name: "country", label: "Country" },
  { name: "paymentTerms", label: "Payment terms" },
  { name: "contactPerson", label: "Contact person" },
  { name: "phone", label: "Phone" },
  { name: "email", label: "Email", type: "email" },
  STATUS,
  { name: "productsNote", label: "What they supply", placeholder: "e.g. CR, GI coils from JSW", span: 3 },
  { name: "address", label: "Address", type: "textarea", span: 3 },
  { name: "notes", label: "Notes", type: "textarea", span: 3 },
];

export const MILL_FIELDS: FieldDef[] = [
  { name: "name", label: "Mill / manufacturer", required: true },
  { name: "code", label: "Code", hint: "Leave blank to auto-generate" },
  { name: "country", label: "Country" },
  STATUS,
  { name: "notes", label: "Notes", type: "textarea", span: 2 },
];

export const ADDRESS_FIELDS: FieldDef[] = [
  { name: "label", label: "Label", required: true, placeholder: "e.g. Chakan plant" },
  { name: "gstin", label: "Consignee GSTIN", hint: "Only if different from the customer's" },
  { name: "address", label: "Address", type: "textarea", required: true, span: 2 },
  { name: "city", label: "City" },
  { name: "state", label: "State" },
  { name: "pincode", label: "PIN code" },
  { name: "isDefault", label: "Default delivery address", type: "checkbox" },
];

/** Turns a DB row into string form values for EntityFormButton. */
export function formValues(row: Record<string, unknown>, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, row[k] === null || row[k] === undefined ? "" : typeof row[k] === "boolean" ? row[k] : String(row[k])]));
}
