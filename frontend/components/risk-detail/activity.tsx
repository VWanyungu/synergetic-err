"use client";

import { Fragment, useRef, useState } from "react";
import { Archive, ArrowLeftRight, Check, ChevronDown, CircleCheck, CircleDot, FileText, History, Pencil, RotateCcw, Tag } from "lucide-react";
import { toast } from "sonner";
import { useOutsideClick } from "@/hooks/use-outside-click";
import { AddFilesButton, FileChips, useUploads } from "@/components/risk-detail/attachments";
import { useCommentHistory, useDescriptionHistory, useEditComment } from "@/hooks/queries/use-risk-detail";
import { TextareaField } from "@/components/risk-form/fields";
import { Modal, RoleBadge, SaveCancel, Skeleton } from "@/components/risk-detail/ui";
import { Markdown } from "@/components/risk-detail/markdown";
import { fmtDate, RESPONSE_LABEL, STATUS_LABEL, type ActivityItem, type HistoryVersion, type RiskDetail } from "@/lib/risk-detail";
import { riskLevel } from "@/lib/risk";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { BELOW, clampToViewport } from "@/components/ui/sheet";

const SHOWN_CHANGES = 4;
const CARD = "rounded-md bg-subtle px-4 py-3.5";

const b = (t: React.ReactNode) => <strong className="font-semibold text-ink">{t}</strong>;
const old = (t: React.ReactNode) => <span className="line-through">{t}</span>;
const label = (map: Record<string, string>, v: string | number | null) => map[String(v)] ?? String(v ?? "");

/** The sentence after the actor's name, plus the icon, for one change event. */
function describe(e: ActivityItem): { icon: React.ReactNode; text: React.ReactNode } {
  const d = e.data;
  const on = <> on {fmtDate(e.createdAt)}</>;
  switch (e.type) {
    case "rating_changed":
      return { icon: <Pencil />, text: <>changed {d.field === "impact" ? "Impact" : "Likelihood"} from {old(d.from)} to {b(d.to)}. Rating is now {b(`${d.rating}, ${riskLevel(Number(d.rating))}`)}{on}</> };
    case "mitigation_status":
      return { icon: <CircleDot />, text: <>changed mitigation status from {old(label(STATUS_LABEL, d.from))} to {b(label(STATUS_LABEL, d.to))}{on}</> };
    case "mitigation_added":
      return { icon: <CircleDot />, text: <>added the mitigation plan {b(d.plan)}{on}</> };
    case "description_edited":
      return { icon: <Pencil />, text: <>edited the description{on}</> };
    case "title_changed":
      return { icon: <Pencil />, text: <>renamed the risk from {old(d.from)} to {b(d.to)}{on}</> };
    case "category_changed":
      return { icon: <Tag />, text: <>changed the category from {old(d.from)} to {b(d.to)}{on}</> };
    case "response_changed":
      return { icon: <Pencil />, text: <>changed the risk response from {old(label(RESPONSE_LABEL, d.from))} to {b(label(RESPONSE_LABEL, d.to))}{on}</> };
    case "division_added":
      return { icon: <Tag />, text: <>added the division {b(d.name)}{on}</> };
    case "division_removed":
      return { icon: <Tag />, text: <>removed the division {b(d.name)}{on}</> };
    case "owner_changed":
      return { icon: <Pencil />, text: d.from ? <>changed the risk owner from {old(d.from)} to {b(d.to ?? "nobody")}{on}</> : <>assigned the risk to {b(d.to ?? "nobody")}{on}</> };
    case "next_review_changed":
      return { icon: <Pencil />, text: <>{d.to ? <>set the next review to {b(fmtDate(String(d.to)))}</> : <>cleared the next review date</>}{on}</> };
    case "reviewed":
      return { icon: <CircleCheck />, text: <>marked this risk as reviewed{on}</> };
    case "transferred":
      return { icon: <ArrowLeftRight />, text: <>transferred this risk from {old(d.from)} to {b(d.to)}{on}</> };
    case "closed":
      return { icon: <CircleCheck />, text: <>closed this risk{d.reason === "accept" ? <> because its response is {b("Accept")}</> : null}{on}</> };
    case "reopened":
      return { icon: <RotateCcw />, text: <>opened this risk{d.reason === "response" ? <> because its response is no longer {b("Accept")}</> : null}{on}</> };
    case "unarchived":
      return { icon: <Archive />, text: <>unarchived this risk{on}</> };
    case "archived":
      return { icon: <Archive />, text: <>archived this risk{on}</> };
    default:
      return { icon: <Pencil />, text: <>updated this risk{on}</> };
  }
}

/** What a version changed against the one before it, e.g. "edited title and description". */
function changes(prev: HistoryVersion | undefined, v: HistoryVersion) {
  if (!prev) return "";
  const what = [prev.title && v.title && prev.title !== v.title && "title", prev.body !== v.body && "description"].filter(Boolean);
  return what.length ? `edited ${what.join(" and ")}` : "";
}

/** "Edited by X ▾": every saved version of a description or comment; opening one shows what changed. */
export function HistoryMenu({ riskId, commentId, text, noun }: { riskId: string; commentId?: string; text: string; noun: string }) {
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClick(ref, () => setOpen(false));
  const desc = useDescriptionHistory(riskId, open && !commentId);
  const comm = useCommentHistory(riskId, commentId ?? "", open && !!commentId);
  const q = commentId ? comm : desc;
  const versions: HistoryVersion[] = q.data ?? [];
  const newestFirst = [...versions].map((v, i) => ({ v, i })).reverse();
  const shown = viewing !== null ? versions[viewing] : null;
  const prev = viewing ? versions[viewing - 1] : null;
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="flex cursor-pointer items-center gap-1 text-[13px] text-ink-muted hover:text-ink">
        {text}
        <ChevronDown className="size-3.5" />
      </button>
      {open && (
        <div ref={clampToViewport} role="menu" className={cn(BELOW, commentId ? "right-0" : "left-0", "absolute top-full z-20 mt-2 w-max min-w-[260px] max-w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.08)]")}>
          <p className="px-3 py-1.5 text-[13px] text-ink-muted">{q.isPending ? "Loading…" : `Edited ${Math.max(versions.length - 1, 0)} ${versions.length === 2 ? "time" : "times"}`}</p>
          {q.isError && <p className="px-3 py-1.5 text-[13px] text-danger-fg">Could not load the history.</p>}
          {newestFirst.map(({ v, i }) => (
            <button key={v.id} type="button" role="menuitem" onClick={() => { setViewing(i); setOpen(false); }} className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 text-left text-[13px] hover:bg-field">
              <span className="whitespace-nowrap font-medium">{v.editor ?? "Someone"}</span>
              <span className="min-w-0 flex-1 truncate text-ink-muted">{[i === 0 && versions.length > 1 ? "created" : commentId ? "" : changes(versions[i - 1], v), fmtDate(v.createdAt)].filter(Boolean).join(" ")}</span>
              {i === versions.length - 1 && versions.length > 1 && <Check className="size-4 shrink-0 text-brand" aria-label="Latest" />}
            </button>
          ))}
        </div>
      )}
      {shown && (
        <Modal title="Edit History" width={680} onClose={() => setViewing(null)}>
          <div className="flex items-center gap-2 px-6 py-4">
            <p className="min-w-0 flex-1 text-[14px] leading-normal text-ink-muted"><span className="font-medium text-ink">{shown.editor ?? "Someone"}</span> {prev ? `edited the ${noun}` : `wrote the ${noun}`} on {fmtDate(shown.createdAt)}</p>
            <p className="shrink-0 text-[13px] leading-normal text-ink-muted">Version {(viewing ?? 0) + 1} of {versions.length}</p>
          </div>
          <div className="flex flex-col gap-2 px-6 pb-5">
            {[...(prev ? [{ kind: "removed" as const, v: prev }] : []), { kind: prev ? ("added" as const) : ("same" as const), v: shown }].map(({ kind, v }) => (
              <div key={kind} className={cn("rounded-md px-4 py-3", kind === "added" && "bg-success-bg", kind === "removed" && "bg-danger-bg")}>
                <span className="sr-only">{kind === "added" ? "Current version" : kind === "removed" ? "Previous version" : ""}</span>
                {v.title && <p className="text-[15px] font-medium leading-[1.6] text-ink">{v.title}</p>}
                <p className="whitespace-pre-wrap text-[15px] leading-[1.6] text-ink">{v.body}</p>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function CardHead({ name, role, what, children }: { name: string; role: string | null; what: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px]">
      <span className="font-medium">{name}</span>
      <RoleBadge role={role} />
      <span className="text-ink-muted">{what}</span>
      <span className="ml-auto flex items-center gap-3">{children}</span>
    </div>
  );
}

const ItemMenu = ({ onEdit, what }: { onEdit: () => void; what: string }) => (
  <button type="button" aria-label={`Edit ${what}`} title={`Edit ${what}`} onClick={onEdit} className="flex size-6 cursor-pointer items-center justify-center rounded hover:bg-line"><Pencil className="size-4" /></button>
);

/** Files are private: ask the API for a short-lived link, then open it. The tab opens first, on the click, so a popup blocker allows it. */
function openAttachment(riskId: string, attachmentId: string) {
  const tab = window.open("", "_blank");
  api<{ url: string }>(`/risks/${riskId}/attachments/${attachmentId}/url`)
    .then(({ url }) => (tab ? (tab.location.href = url) : window.location.assign(url)))
    .catch((e: Error) => {
      tab?.close();
      toast.error(e.message);
    });
}

function CommentCard({ item, riskId, mine }: { item: ActivityItem; riskId: string; mine: boolean }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.body ?? "");
  const edit = useEditComment(riskId);
  const { files, setFiles, uploading, upload } = useUploads(riskId, item.attachments);
  const filesChanged = files.length !== item.attachments.length || files.some((f) => !item.attachments.some((a) => a.id === f.id));
  const save = () => edit.mutate({ commentId: item.id, body: text, attachmentIds: files.map((f) => f.id) }, { onSuccess: () => { setEditing(false); toast.success("Comment updated"); }, onError: (e) => toast.error(e.message) });
  const name = item.actor?.name ?? "Someone";
  return (
    <div className={CARD}>
      <CardHead name={name} role={item.actor?.role ?? null} what={<>commented on {fmtDate(item.createdAt)}</>}>
        {item.edited && <HistoryMenu riskId={riskId} commentId={item.id} text={`Edited by ${name}`} noun="comment" />}
        {mine && !editing && <ItemMenu what="comment" onEdit={() => { setText(item.body ?? ""); setFiles(item.attachments); setEditing(true); }} />}
      </CardHead>
      {editing ? (
        <div className="mt-3 flex flex-col gap-2" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files); }}>
          <TextareaField label="Edit comment" value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => e.clipboardData.files.length && (e.preventDefault(), upload(e.clipboardData.files))} maxLength={10000} />
          <FileChips files={files} setFiles={setFiles} uploading={uploading} />
          <AddFilesButton upload={upload} className="flex w-fit cursor-pointer items-center gap-2 text-left text-[13px] text-ink-muted hover:text-ink" />
          <div className="flex items-center justify-end gap-3">
            <SaveCancel busy={edit.isPending} disabled={!text.trim() || uploading > 0 || (text.trim() === item.body && !filesChanged)} onSave={save} onCancel={() => setEditing(false)} />
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          <Markdown text={item.body ?? ""} />
          {item.attachments.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {item.attachments.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => openAttachment(riskId, a.id)} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-[13px] hover:bg-field">
                    <FileText className="size-3.5" aria-hidden />
                    {a.name}
                    <span className="text-ink-muted">{a.bytes < 1048576 ? `${Math.max(1, Math.round(a.bytes / 1024))} KB` : `${(a.bytes / 1048576).toFixed(1)} MB`}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Event({ item }: { item: ActivityItem }) {
  const { icon, text } = describe(item);
  const name = item.actor?.name ?? "Someone";
  return (
    <div className="relative flex items-center gap-3 py-1 text-[14px] leading-normal text-ink-muted">
      <span className="relative flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-brand-bg text-ink [&_svg]:size-3.5">{icon}</span>
      <p><strong className="font-medium text-ink">{name}</strong> {text}</p>
    </div>
  );
}

/** History of the risk: comments and changes. Collapsed until asked for, and can be minimised again. */
function ActivitySection({ risk, items, loading, userId }: { risk: RiskDetail; items: ActivityItem[] | undefined; loading: boolean; userId: string | null }) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const all = items ?? [];
  const changeItems = all.filter((i) => i.type !== "comment");
  const hidden = showAll ? 0 : Math.max(changeItems.length - SHOWN_CHANGES, 0);
  const hiddenIds = new Set(changeItems.slice(0, hidden).map((c) => c.id));
  const firstHidden = all.findIndex((i) => hiddenIds.has(i.id));

  return (
    <section aria-label="Activity" className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="risk-activity"
        onClick={() => setOpen(!open)}
        className="group flex w-full cursor-pointer items-center gap-3 rounded-md bg-subtle px-4 py-3 text-left transition-colors duration-300 hover:bg-field"
      >
        <History className="size-4 shrink-0 text-ink-muted" aria-hidden />
        <span className="text-[14px] font-medium">Activity</span>
        <span className="ml-auto flex items-center gap-1.5 text-[13px] text-ink-muted">
          {open ? "Minimize" : "Show activity"}
          <ChevronDown className={cn("size-4 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]", open && "rotate-180")} aria-hidden />
        </span>
      </button>

      {open && (
        <div id="risk-activity" className="animate-fade-up px-4">
          {loading ? (
            <div className="flex flex-col gap-3 py-3"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-24" /><Skeleton className="h-8 w-1/2" /></div>
          ) : all.length === 0 ? (
            <p className="px-1 py-4 text-[14px] text-ink-muted">No comments or changes yet.</p>
          ) : (
            <ul className="relative flex flex-col gap-1 py-1 before:absolute before:bottom-2 before:left-4 before:top-2 before:w-px before:bg-line">
              {all.map((i, idx) => (
                <Fragment key={i.id}>
                  {idx === firstHidden && hidden > 0 && (
                    <li className="relative flex items-center gap-3 py-2 text-[14px] text-ink-muted">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface"><History className="size-3.5" /></span>
                      <p>{hidden} earlier {hidden === 1 ? "change" : "changes"} hidden. <button type="button" onClick={() => setShowAll(true)} className="cursor-pointer font-medium text-brand hover:underline">Show all</button></p>
                    </li>
                  )}
                  {hiddenIds.has(i.id) ? null : (
                    <li className="animate-fade-up relative py-1" style={{ "--delay": `${Math.min(idx, 8) * 40}ms` } as React.CSSProperties}>
                      {i.type === "comment" ? <CommentCard item={i} riskId={risk.id} mine={!!userId && i.actor?.id === userId} /> : <Event item={i} />}
                    </li>
                  )}
                </Fragment>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export function Activity({ risk, items, loading, userId }: { risk: RiskDetail; items: ActivityItem[] | undefined; loading: boolean; userId: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <ActivitySection risk={risk} items={items} loading={loading} userId={userId} />
    </div>
  );
}
