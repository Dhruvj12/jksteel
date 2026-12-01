import { Card, Skeleton } from "@/components/ui";

// Shown instantly while a page's data loads (Doherty threshold: respond in < 400 ms,
// even if the full answer takes longer). Mirrors the common header + stats + table layout
// so content does not jump when it arrives.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mb-6">
        <Skeleton className="mb-2 h-3 w-40" />
        <Skeleton className="h-6 w-64" />
        <Skeleton className="mt-2 h-4 w-[min(520px,90%)]" />
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[86px] rounded-[var(--radius-card)]" />)}
      </div>
      <Card>
        <div className="flex gap-2 border-b border-line px-4 py-3"><Skeleton className="h-9 w-72" /><Skeleton className="h-9 w-36" /><Skeleton className="h-9 w-36" /></div>
        <div className="divide-y divide-line/70">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3">
              <Skeleton className="h-4 w-32" /><Skeleton className="h-4 flex-1" /><Skeleton className="h-4 w-20" /><Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
