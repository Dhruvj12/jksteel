import { type SP } from "@/components/list";
import { DispatchList } from "./dispatch-list";

export const metadata = { title: "Dispatches" };

export default async function Dispatches({ searchParams }: { searchParams: Promise<SP> }) {
  return <DispatchList sp={await searchParams} path="/operations/dispatches" title="Dispatches" description="Every load leaving a warehouse. Stock is deducted only when a dispatch is confirmed." />;
}
