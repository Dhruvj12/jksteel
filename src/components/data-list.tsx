import type { ReactNode } from "react";
import { Table, THead, TH, TD, TR, EmptyState } from "@/components/ui";
import { Pagination, type SP } from "@/components/list";
import { RowLink } from "@/components/client/row-link";

export type Col<T> = { label: ReactNode; render: (row: T) => ReactNode; align?: "right" | "center"; className?: string; mono?: boolean };

/**
 * A plain, readable table: bold small-caps header, whole row clickable when `href` is given,
 * a teaching empty state, and pagination. Used by every list page so they all behave the same.
 */
export function DataList<T extends { id: string }>({
  rows, cols, href, total, page, pageSize, path, sp, empty,
}: {
  rows: T[];
  cols: Col<T>[];
  href?: (row: T) => string;
  total?: number;
  page?: number;
  pageSize?: number;
  path?: string;
  sp?: SP;
  empty: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode };
}) {
  if (!rows.length) return <EmptyState {...empty} />;
  return (
    <>
      <Table>
        <THead><tr>{cols.map((c, i) => <TH key={i} align={c.align}>{c.label}</TH>)}</tr></THead>
        <tbody>
          {rows.map((r) => {
            const cells = cols.map((c, i) => <TD key={i} align={c.align} mono={c.mono} className={c.className}>{c.render(r)}</TD>);
            return href ? <RowLink key={r.id} href={href(r)}>{cells}</RowLink> : <TR key={r.id}>{cells}</TR>;
          })}
        </tbody>
      </Table>
      {total !== undefined && page && pageSize && path && sp && total > pageSize && <Pagination path={path} sp={sp} page={page} pageSize={pageSize} total={total} />}
    </>
  );
}

export const OPEN = "open";
/** Status filter options with an "Open" shortcut first. */
export function statusOptions(statuses: string[], openLabel = "Open (not closed)") {
  return [{ value: OPEN, label: openLabel }, ...statuses.map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ") }))];
}
