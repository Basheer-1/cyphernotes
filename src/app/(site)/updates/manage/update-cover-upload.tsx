"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { detachUpdateCover, finishUpdateCover, prepareUpdateCover } from "../media-actions";

async function encode(file: File): Promise<Blob> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12 * 1048576)
    throw Error("Select a JPG, PNG or WebP under 12 MiB.");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width < 150 || bitmap.height < 150 || bitmap.width * bitmap.height > 25_000_000)
      throw Error("Image dimensions are too small or too large.");
    let best: Blob | null = null;
    for (const edge of [2400, 2100, 1800]) {
      const factor = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * factor));
      canvas.height = Math.max(1, Math.round(bitmap.height * factor));
      try {
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) throw Error("Image conversion unavailable.");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
        for (const q of [0.88, 0.8, 0.72]) {
          const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,"image/webp",q));
          if (!blob || blob.type !== "image/webp") throw Error("Your browser cannot encode WebP.");
          if (blob.size >= 50 && blob.size <= 3145728) {
            if (!best || blob.size < best.size) best = blob;
            if (blob.size <= file.size * 0.85) return blob;
          }
        }
      } finally { canvas.width=0;canvas.height=0; }
    }
    if (best) return best;
    throw Error("This picture is too complex. Try a smaller original image.");
  } finally { bitmap.close(); }
}
export function UpdateCoverUpload({ id, hasCover, status }:{
  id:string;hasCover:boolean;status:"draft"|"published"|"archived";
}) {
  const router=useRouter();
  const input=useRef<HTMLInputElement>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  if (status!=="draft")return <p className="text-xs text-muted">To replace or remove the image, an administrator must return this post to draft first.</p>;
  async function upload() {
    const file=input.current?.files?.[0];
    if(!file)return setMessage("Choose an image first.");
    setBusy(true);setMessage("Compressing the image for R2…");
    try {
      const blob=await encode(file);
      const originalKiB=(file.size/1024).toFixed(0);
      const optimizedKiB=(blob.size/1024).toFixed(0);
      const delta=Math.round((1-blob.size/file.size)*100);
      setMessage(`Compressed JPG/PNG/WebP in your browser: ${originalKiB} KiB → ${optimizedKiB} KiB WebP (${delta >= 0 ? delta+"% smaller" : Math.abs(delta)+"% larger"}). Uploading…`);
      const ticket=await prepareUpdateCover(id,blob.size);
      if(!ticket.ok)throw Error(ticket.error);
      const {url,headers,path}=ticket.data as {url:string;headers:Record<string,string>;path:string};
      if(!url?.startsWith("https://") || !path)throw Error("Invalid private upload ticket.");
      setMessage("Uploading private WebP to Cloudflare R2…");
      const response=await fetch(url,{method:"PUT",headers,body:blob});
      if(!response.ok)throw Error("R2 upload failed. Check browser CORS and retry.");
      setMessage("Verifying image in R2…");
      const finished=await finishUpdateCover(id,path);
      if(!finished.ok)throw Error(finished.error);
      setMessage(`Cover saved in private R2 as compressed WebP (${originalKiB} KiB original → ${optimizedKiB} KiB WebP). Refreshing…`);
      if(input.current)input.current.value="";
      router.refresh();
    }catch(e) {setMessage(e instanceof Error?e.message:"Unable to upload image.");}
    finally {setBusy(false);}
  }
  async function remove() {
    if (!window.confirm("Remove this draft’s image from R2? The written update is preserved."))return;
    setBusy(true);
    try {
      const result=await detachUpdateCover(id);
      if(!result.ok) throw Error(result.error);
      setMessage("Cover removed. Text and draft preserved.");
      router.refresh();
    } catch(e){setMessage(e instanceof Error?e.message:"Unable to remove cover.");}
    finally {setBusy(false);}
  }
  return <div className="space-y-3 rounded-xl border border-line p-4">
    <h4 className="font-semibold">{hasCover?"Replace cover image":"Add cover image"} <span className="text-xs font-normal text-muted">(optional)</span></h4>
    <p className="text-xs text-muted">JPG/PNG/WebP, max 12 MiB original. Browser creates one clear, compressed WebP (up to 2400px, 3 MiB) in private R2. The same image becomes a thumbnail and full article image.</p>
    <input ref={input} disabled={busy} type="file" accept="image/jpeg,image/png,image/webp"
      className="block w-full text-sm" aria-label="Choose cover image"/>
    <div className="flex flex-wrap gap-3">
      <button type="button" onClick={() => void upload()} disabled={busy}
        className="min-h-11 rounded-xl bg-accent-fill px-4 py-2 font-medium text-white disabled:opacity-60">
        {busy?"Working…":"Upload cover to R2"}
      </button>
      {hasCover && <button type="button" onClick={() => void remove()} disabled={busy}
        className="min-h-11 rounded-xl border border-line px-4 py-2 font-medium disabled:opacity-60">Remove image only</button>}
    </div>
    {message && <p role="status" className="text-sm text-muted">{message}</p>}
  </div>;
}
