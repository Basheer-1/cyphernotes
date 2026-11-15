"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteArchivedBatch } from "../archive-actions";

/** Incremental cleanup avoids server timeouts and shows which batches succeeded. */
export function ArchiveBulkDelete({ initialCount }: { initialCount: number }) {
  const router=useRouter();
  const cancel=useRef(false);
  const [confirmation,setConfirmation]=useState("");
  const [busy,setBusy]=useState(false);
  const [report,setReport]=useState("");
  const [deleted,setDeleted]=useState(0);
  async function start() {
    if(confirmation!=="DELETE ARCHIVED") {
      setReport("Type DELETE ARCHIVED exactly to confirm.");
      return;
    }
    if(!window.confirm("Permanently delete ALL archived updates and their R2 images? This cannot be undone."))return;
    cancel.current=false;
    setBusy(true);
    setDeleted(0);
    setReport("Deleting archived updates in verified batches…");
    let total=0;
    try {
      for(let round=0;round<100;round++) {
        if(cancel.current) {setReport(`Stopped after deleting ${total} archived posts.`);break;}
        const result=await deleteArchivedBatch("DELETE ARCHIVED");
        total+=result.deleted;
        setDeleted(total);
        if(!result.ok) {setReport(`Stopped: ${result.error} Deleted so far: ${total}.`);break;}
        if(result.remaining===0) {
          setReport(`Archive cleaned. Permanently deleted ${total} archived posts and their R2 images.`);
          setConfirmation("");
          break;
        }
        setReport(`Deleted ${total}; ${result.remaining} still archived. Continuing…`);
        if(result.deleted===0)break;
        if(round===99)setReport(`Deleted ${total}. More archived posts remain; run Delete All again to continue.`);
      }
    }catch(e){setReport(`Stopped after ${total} deletions. Reload and retry if needed.`);}
    finally{setBusy(false);router.refresh();}
  }
  return <section className="my-5 space-y-4 rounded-xl border border-line p-5">
    <h3 className="font-semibold">Archived updates cleanup</h3>
    <p className="text-sm text-muted">Expired posts automatically enter the archive. Their R2 images remain stored until you delete them. Only admins may permanently delete archived posts.</p>
    <p className="text-sm text-muted">This control deletes archived posts in small batches, with progress and a stop option. Published updates, contributor notes and other roles are never deleted.</p>
    <label className="block text-sm font-medium">
      Type DELETE ARCHIVED to confirm
      <input value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={busy}
        autoComplete="off" className="mt-2 min-h-11 w-full rounded-xl border border-line bg-surface-solid px-3"/>
    </label>
    <div className="flex flex-wrap gap-3">
      <button type="button" onClick={()=>void start()} disabled={busy || confirmation!=="DELETE ARCHIVED"}
        className="min-h-11 rounded-xl border border-red-500/50 px-5 font-semibold text-red-500 disabled:opacity-50">
        {busy?"Deleting…":`Delete all archived (${initialCount})`}
      </button>
      {busy && <button type="button" onClick={()=>{cancel.current=true;setReport("Stopping after the current batch…");}}
        className="min-h-11 rounded-xl border border-line px-4 text-sm">Stop after current batch</button>}
    </div>
    {report && <p role="status" className="text-sm text-muted">{report} {busy && deleted>0?`(${deleted} removed)`:""}</p>}
  </section>;
}
