"use client";

import { useEffect, useMemo, useState } from "react";
import { Field, inputClass, Card, CardHeader, CardBody } from "@/components/ui";
import { Combobox, type Option } from "@/components/client/controls";
import { useAction, FormError, SubmitButton } from "@/components/client/dialogs";
import { saveProductAction } from "../catalog-actions";

type Cat = { id: string; name: string; parentId: string | null; hsnCode: string | null };
type Attr = { id: string; code: string; label: string; dataType: string; unit: string | null; options: string[]; required: boolean; scope: string; description: string | null };
export type ProductValues = Record<string, string>;

const FORMS = ["COIL", "SLIT_COIL", "SHEET", "STRIP", "TAPE", "PLATE", "OTHER"];

export function ProductForm({ id, initial, initialAttributes, categories, grades, warehouses, units }: { id?: string; initial: ProductValues; initialAttributes?: Record<string, string>; categories: Cat[]; grades: Option[]; warehouses: Option[]; units: Option[] }) {
  const [v, setV] = useState<ProductValues>(initial);
  const [attrs, setAttrs] = useState<Attr[]>([]);
  const [attrVals, setAttrVals] = useState<Record<string, string>>(initialAttributes ?? {});
  const a = useAction();
  const tops = categories.filter((c) => !c.parentId);
  const subs = useMemo(() => categories.filter((c) => c.parentId === v.categoryId), [categories, v.categoryId]);
  const set = (k: string, val: string) => setV((x) => ({ ...x, [k]: val }));
  const inp = (k: string, type = "text") => <input type={type} step="any" value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)} className={inputClass} />;

  useEffect(() => {
    if (!v.categoryId) { setAttrs([]); return; }
    fetch(`/api/category-attributes?category=${v.categoryId}&sub=${v.subcategoryId ?? ""}`).then((r) => r.json()).then((d: Attr[]) => setAttrs(d.filter((x) => x.scope === "PRODUCT")));
  }, [v.categoryId, v.subcategoryId]);

  useEffect(() => {
    // default HSN from category if empty
    if (!v.hsnCode) {
      const c = categories.find((x) => x.id === (v.subcategoryId || v.categoryId));
      if (c?.hsnCode && c.hsnCode.length >= 4) set("hsnCode", c.hsnCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.categoryId, v.subcategoryId]);

  const isCoil = ["COIL", "SLIT_COIL", "STRIP", "TAPE"].includes(v.form ?? "COIL");
  const hasLength = ["SHEET", "PLATE", "TAPE", "OTHER"].includes(v.form ?? "");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    a.exec(() => saveProductAction({ ...v, attributes: attrVals }, id), { redirect: (d) => `/inventory/products/${(d as { id: string }).id}` });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Card>
        <CardHeader title="Identity & classification" />
        <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field label="Product name" required className="md:col-span-2" error={a.fieldErrors.name}>{inp("name")}</Field>
          <Field label="SKU" hint="Leave blank to auto-generate" error={a.fieldErrors.sku}>{inp("sku")}</Field>
          <Field label="Category" required error={a.fieldErrors.categoryId}>
            <select value={v.categoryId ?? ""} onChange={(e) => setV({ ...v, categoryId: e.target.value, subcategoryId: "" })} className={inputClass}>
              <option value="">Select category</option>
              {tops.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Subcategory">
            <select value={v.subcategoryId ?? ""} onChange={(e) => set("subcategoryId", e.target.value)} className={inputClass} disabled={!subs.length}>
              <option value="">{subs.length ? "Select subcategory" : "None"}</option>
              {subs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Form">
            <select value={v.form ?? "COIL"} onChange={(e) => set("form", e.target.value)} className={inputClass}>
              {FORMS.map((f) => <option key={f} value={f}>{f.replace("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</option>)}
            </select>
          </Field>
          <Field label="Description" className="md:col-span-3"><textarea value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} className={`${inputClass} h-16 py-2`} /></Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Specification" description="Default specification. Each physical coil records its own actual values." />
        <CardBody className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Field label="Grade"><Combobox value={v.grade || null} onChange={(g, o) => set("grade", o?.label ?? g ?? "")} options={grades.map((g) => ({ ...g, value: g.label }))} placeholder="Select or search grade" /></Field>
          <Field label="Standard" error={a.fieldErrors.standard}>{inp("standard")}</Field>
          <Field label="Material type" error={a.fieldErrors.materialType}>{inp("materialType")}</Field>
          <Field label="Steel family" hint="e.g. CR, GI, GA, AZ" error={a.fieldErrors.steelFamily}>{inp("steelFamily")}</Field>
          <Field label="Base metal" hint="CR / HR base" error={a.fieldErrors.baseMetal}>{inp("baseMetal")}</Field>
          <Field label="Coating type" error={a.fieldErrors.coatingType}>{inp("coatingType")}</Field>
          <Field label="Coating weight" hint="Z275, AZ150, ZF100…" error={a.fieldErrors.coatingWeight}>{inp("coatingWeight")}</Field>
          <Field label="Surface finish" error={a.fieldErrors.surfaceFinish}>{inp("surfaceFinish")}</Field>
          <Field label="Thickness (mm)" error={a.fieldErrors.thicknessMm}>{inp("thicknessMm", "number")}</Field>
          <Field label="Width (mm)" error={a.fieldErrors.widthMm}>{inp("widthMm", "number")}</Field>
          {hasLength && <Field label="Length (mm)" error={a.fieldErrors.lengthMm}>{inp("lengthMm", "number")}</Field>}
          {isCoil && <Field label="Inner diameter (mm)" error={a.fieldErrors.innerDiameterMm}>{inp("innerDiameterMm", "number")}</Field>}
          {isCoil && <Field label="Outer diameter (mm)" error={a.fieldErrors.outerDiameterMm}>{inp("outerDiameterMm", "number")}</Field>}
          <Field label="Packaging" error={a.fieldErrors.packaging}>{inp("packaging")}</Field>
        </CardBody>
      </Card>

      {attrs.length > 0 && (
        <Card>
          <CardHeader title="Category attributes" description="Configured per category in Administration → Category Configuration" />
          <CardBody className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {attrs.map((at) => (
              <Field key={at.id} label={`${at.label}${at.unit ? ` (${at.unit})` : ""}`} required={at.required} hint={at.description ?? undefined}>
                {at.dataType === "SELECT" ? (
                  <select value={attrVals[at.id] ?? ""} onChange={(e) => setAttrVals({ ...attrVals, [at.id]: e.target.value })} className={inputClass}>
                    <option value="">—</option>
                    {at.options.map((o) => <option key={o}>{o}</option>)}
                  </select>
                ) : at.dataType === "BOOLEAN" ? (
                  <select value={attrVals[at.id] ?? ""} onChange={(e) => setAttrVals({ ...attrVals, [at.id]: e.target.value })} className={inputClass}><option value="">—</option><option>Yes</option><option>No</option></select>
                ) : (
                  <input type={at.dataType === "NUMBER" ? "number" : at.dataType === "DATE" ? "date" : "text"} step="any" value={attrVals[at.id] ?? ""} onChange={(e) => setAttrVals({ ...attrVals, [at.id]: e.target.value })} className={inputClass} />
                )}
              </Field>
            ))}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Stocking, tax & sourcing" />
        <CardBody className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Field label="Unit of measure"><select value={v.uom ?? "KG"} onChange={(e) => set("uom", e.target.value)} className={inputClass}>{units.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select></Field>
          <Field label="Secondary unit"><select value={v.secondaryUom ?? ""} onChange={(e) => set("secondaryUom", e.target.value)} className={inputClass}><option value="">None</option>{units.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select></Field>
          <Field label="HSN code" error={a.fieldErrors.hsnCode}>{inp("hsnCode")}</Field>
          <Field label="Barcode" hint="Optional external barcode" error={a.fieldErrors.barcode}>{inp("barcode")}</Field>
          <Field label="Preferred supplier"><Combobox value={v.preferredSupplierId || null} onChange={(x) => set("preferredSupplierId", x ?? "")} loadUrl="/api/lookup/suppliers" placeholder="Search suppliers" /></Field>
          <Field label="Preferred mill"><Combobox value={v.preferredMillId || null} onChange={(x) => set("preferredMillId", x ?? "")} loadUrl="/api/lookup/mills" placeholder="Search mills" /></Field>
          <Field label="Default warehouse"><select value={v.defaultWarehouseId ?? ""} onChange={(e) => set("defaultWarehouseId", e.target.value)} className={inputClass}><option value="">None</option>{warehouses.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}</select></Field>
          <Field label="Standard cost (₹/kg)" error={a.fieldErrors.standardCostPerKg}>{inp("standardCostPerKg", "number")}</Field>
          <Field label="Reorder level (kg)" hint="Low-stock alert below this" error={a.fieldErrors.reorderLevelKg}>{inp("reorderLevelKg", "number")}</Field>
          <Field label="Minimum stock (kg)" hint="Critical alert below this" error={a.fieldErrors.minStockKg}>{inp("minStockKg", "number")}</Field>
          <Field label="Maximum stock (kg)" error={a.fieldErrors.maxStockKg}>{inp("maxStockKg", "number")}</Field>
          <Field label="Status"><select value={v.status ?? "ACTIVE"} onChange={(e) => set("status", e.target.value)} className={inputClass}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="ARCHIVED">Archived</option></select></Field>
          <Field label="Notes" className="col-span-2 md:col-span-4"><textarea value={v.notes ?? ""} onChange={(e) => set("notes", e.target.value)} className={`${inputClass} h-16 py-2`} /></Field>
        </CardBody>
      </Card>

      <FormError error={a.error} />
      <div className="flex justify-end gap-2">
        <SubmitButton pending={a.pending} done={a.done}>{id ? "Save product" : "Create product"}</SubmitButton>
      </div>
    </form>
  );
}
