import { FileText, Image as ImageIcon, Paperclip } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/utils";
import { Uploader } from "./client/uploader";
import { getSettings } from "@/server/services/settings";

export async function Attachments({ entityType, entityId, title = "Documents", defaultDocType = "OTHER" }: { entityType: string; entityId: string; title?: string; defaultDocType?: string }) {
  const user = await getCurrentUser();
  const [docs, settings] = await Promise.all([
    db.document.findMany({ where: { entityType, entityId }, orderBy: { createdAt: "desc" } }),
    getSettings(),
  ]);
  const canUpload = !!user?.permissions.has("documents.upload");
  const canView = !!user?.permissions.has("documents.view");
  return (
    <Card>
      <CardHeader title={title} description={`${docs.length} file${docs.length === 1 ? "" : "s"}`} actions={canUpload && <Uploader entityType={entityType} entityId={entityId} docTypes={settings.documents.docTypes} defaultDocType={defaultDocType} />} />
      {docs.length === 0 ? (
        <div className="flex items-center gap-2 px-4 py-5 text-sm text-muted"><Paperclip className="h-4 w-4" /> No documents attached yet.</div>
      ) : (
        <ul className="divide-y divide-line/70">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
              {d.mimeType.startsWith("image/") ? <ImageIcon className="h-4 w-4 shrink-0 text-muted" /> : <FileText className="h-4 w-4 shrink-0 text-muted" />}
              <div className="min-w-0 flex-1">
                {canView ? (
                  <a href={`/api/documents/${d.id}?inline=1`} target="_blank" rel="noreferrer" className="block truncate text-sm font-medium text-ink hover:text-accent">{d.title ?? d.fileName}</a>
                ) : (
                  <span className="block truncate text-sm font-medium">{d.title ?? d.fileName}</span>
                )}
                <span className="text-xs text-muted">{d.docType.replace(/_/g, " ").toLowerCase()} · {(d.sizeBytes / 1024).toFixed(0)} KB · {fmtDateTime(d.createdAt)}</span>
              </div>
              {canView && <a href={`/api/documents/${d.id}`} className="text-xs text-muted hover:text-ink">Download</a>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
