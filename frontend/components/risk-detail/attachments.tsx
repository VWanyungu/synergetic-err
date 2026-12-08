"use client";

import { useRef, useState } from "react";
import { LoaderCircle, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { uploadAttachment } from "@/hooks/queries/use-risk-detail";
import type { Attachment } from "@/lib/risk-detail";

const MAX_BYTES = 10 * 1024 * 1024;

/** Files staged on a comment (new or being edited): uploads them one by one and tracks the list. */
export function useUploads(riskId: string, initial: Attachment[] = []) {
  const [files, setFiles] = useState<Attachment[]>(initial);
  const [uploading, setUploading] = useState(0);
  const upload = async (list: FileList | File[]) => {
    for (const f of Array.from(list)) {
      if (f.size > MAX_BYTES) { toast.error(`${f.name} is over 10 MB.`); continue; }
      setUploading((n) => n + 1);
      try {
        const a = await uploadAttachment(riskId, f);
        setFiles((prev) => [...prev, a]);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Upload failed");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };
  return { files, setFiles, uploading, upload };
}

type Uploads = ReturnType<typeof useUploads>;

export function FileChips({ files, setFiles, uploading }: Pick<Uploads, "files" | "setFiles" | "uploading">) {
  if (!files.length && !uploading) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pl-3 pr-1.5 text-[13px]">
          {f.name}
          <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((x) => x.id !== f.id))} className="flex size-5 cursor-pointer items-center justify-center rounded-full hover:bg-field"><X className="size-3" /></button>
        </li>
      ))}
      {uploading > 0 && <li className="flex items-center gap-1.5 px-2 py-1 text-[13px] text-ink-muted"><LoaderCircle className="size-3.5 animate-spin" />Uploading…</li>}
    </ul>
  );
}

export function AddFilesButton({ upload, className }: { upload: Uploads["upload"]; className: string }) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" onClick={() => picker.current?.click()} className={className}>
        <Paperclip className="size-3.5" aria-hidden />
        Paste, drop, or click to add files
      </button>
      <input ref={picker} type="file" multiple hidden onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ""; }} />
    </>
  );
}
