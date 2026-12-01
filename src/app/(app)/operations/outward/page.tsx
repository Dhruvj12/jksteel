import { type SP } from "@/components/list";
import { DispatchList } from "../dispatches/dispatch-list";

export const metadata = { title: "Outward" };

// Outward = the loading bay view: dispatches waiting to be confirmed come first.
export default async function Outward({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  return <DispatchList sp={{ status: "open", ...sp }} path="/operations/outward" title="Outward" description="Loads being prepared at the gate. Confirm each one (or verify its E-Way Bill) to deduct the stock." />;
}
