import { requirePagePermission } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "../product-form";
import { productFormData } from "../form-data";

export const metadata = { title: "New product" };

export default async function NewProduct() {
  await requirePagePermission("products.manage");
  const d = await productFormData();
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Products", href: "/inventory/products" }, { label: "New" }]} title="New product" description="Define a product and its default specification. Category attributes appear once you choose a category." />
      <ProductForm initial={{ form: "COIL", uom: "KG", status: "ACTIVE" }} {...d} />
    </>
  );
}
