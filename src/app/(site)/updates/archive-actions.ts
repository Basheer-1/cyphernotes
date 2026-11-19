"use server";
import { revalidatePath } from "next/cache";
import { requireUpdatesAdmin } from "@/lib/updates/auth";
import { requireAdmin } from "@/lib/auth/staff";
import { field, UUID } from "@/lib/notes/validation";
import type { ActionState } from "@/components/staff/action-form";

function refresh() {
  revalidatePath("/updates/manage");
  revalidatePath("/updates");
}
async function permanentDelete(id: string): Promise<boolean> {
  await requireAdmin();
  const actor=await requireUpdatesAdmin();
  const {data,error}=await actor.db.functions.invoke("updates-media", {
    body:{op:"delete",id},
  });
  return !error && data?.ok===true;
}
export async function deleteArchivedUpdate(_old:ActionState, form:FormData):Promise<ActionState> {
  const id=field(form,"id");
  if(!UUID.test(id))return {error:"Invalid archive entry."};
  const actor=await requireUpdatesAdmin();
  const {data,error}=await actor.db.from("university_updates")
    .select("id").eq("id",id).eq("status","archived").maybeSingle();
  if(error || !data)return {error:"Only archived updates can be permanently deleted."};
  if(!await permanentDelete(id))return {error:"Could not delete archived update or its R2 image. Nothing else was changed."};
  refresh();
  return {success:"Archived post and its R2 cover permanently deleted."};
}
export async function deleteAllArchivedUpdates(_old:ActionState,form:FormData):Promise<ActionState> {
  await requireAdmin();
  await requireUpdatesAdmin();
  if(field(form,"confirmation")!=="DELETE ARCHIVED")
    return {error:"Type DELETE ARCHIVED exactly to confirm permanent cleanup."};
  const actor=await requireUpdatesAdmin();
  const {data,error}=await actor.db.from("university_updates")
    .select("id").eq("status","archived").order("created_at").limit(25);
  if(error || !data)return {error:"Could not load archived updates."};
  let completed=0;
  for(const post of data) {
    if(!await permanentDelete(post.id))break;
    completed++;
  }
  refresh();
  if(!data.length)return {success:"Archive already empty. Nothing deleted."};
  if(!completed)return {error:"Deletion did not complete. No other posts were touched."};
  return {success:`Deleted ${completed} archived post(s) and their stored R2 covers. Reload and repeat for any remaining archive batches.`};
}

/** One bounded pass so the browser can safely repeat batches until empty.
 * The Edge service independently checks administrator identity on each item. */
export async function deleteArchivedBatch(confirmation:string) {
  if (confirmation!=="DELETE ARCHIVED") return {ok:false,deleted:0,remaining:0,error:"Invalid confirmation."};
  const actor=await requireUpdatesAdmin();
  const {data,error}=await actor.db.from("university_updates")
    .select("id").eq("status","archived").order("created_at").limit(10);
  if(error || !data)return {ok:false,deleted:0,remaining:0,error:"Could not read archived entries."};
  let deleted=0;
  for(const item of data) {
    if(!await permanentDelete(item.id))break;
    deleted++;
  }
  const {count,error:countError}=await actor.db.from("university_updates")
    .select("id",{count:"exact",head:true}).eq("status","archived");
  refresh();
  if(countError)return {ok:false,deleted,remaining:0,error:"Some deleted; unable to verify remaining count."};
  if(data.length && deleted===0)return {ok:false,deleted,remaining:count??0,error:"Deletion failed. Existing entries were preserved."};
  return {ok:true,deleted,remaining:count??0};
}
