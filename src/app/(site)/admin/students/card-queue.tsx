import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/staff/action-form";
import { reviewCard } from "./card-actions";
type Card = {
 student_id: string; student_name: string; department: string | null;
 user_id: string; status: string; started_at: string; expires_at: string;
 submitted_at: string | null; has_card: boolean;
};
export async function StudentCardQueue() {
 await requireAdmin();
 const db = await createClient();
 const { data, error } = await db.rpc("admin_card_queue");
 if (error || !Array.isArray(data)) throw new Error("Unable to load Student Card reviews.");
 const cards = data as Card[];
 return <section className="glass-panel space-y-5 p-6 sm:p-10">
   <h2 className="text-2xl font-semibold">Student Card verification</h2>
   <p className="text-sm text-muted">Compare name, photo and Student ID with independent university records.
   Do not treat the card image alone as proof. Expired unverified IDs remain here for investigation.</p>
   {cards.length === 0 && <p className="text-muted">No Student Cards awaiting review.</p>}
   {cards.map(card => <article key={card.student_id}
       className="space-y-3 rounded-xl border border-line bg-surface-solid p-5">
     <h3 className="break-words font-semibold">{card.student_name}</h3>
     <p className="break-all text-sm text-muted">{card.student_id} · {card.department || "Unknown department"}</p>
     <p className="text-sm">Status: <strong className="capitalize">{card.status}</strong>
       {card.submitted_at ? " · Student Card uploaded" : " · No card uploaded"}</p>
     <p className="text-xs text-muted">Deadline: {new Date(card.expires_at).toLocaleString("en-GB",{timeZone:"Asia/Karachi"})} PKT</p>
     {card.has_card && <a className="inline-flex min-h-11 items-center text-accent underline"
       href={`/api/admin/student-cards/${card.user_id}`} target="_blank" rel="noopener noreferrer">
       View private Student Card
     </a>}
     {card.submitted_at && ["pending","rejected"].includes(card.status) && (
       <ActionForm action={reviewCard} label="Record verification decision"
       confirm="Confirm the identity was independently checked against trustworthy records?">
         <input type="hidden" name="student_id" value={card.student_id}/>
         <label className="block text-sm">Decision
           <select name="decision" className="vip-input mt-2">
             <option value="approved">Approve student identity</option>
             <option value="rejected">Reject card — allow resubmission</option>
           </select>
         </label>
         <label className="block text-sm">Review reason
           <textarea name="reason" required minLength={5} maxLength={500}
             className="vip-input mt-2" rows={2}/>
         </label>
       </ActionForm>
     )}
     {card.status === "expired" && <p className="text-sm text-muted">
       Account was unlinked due to missing verification. Use Student access and recovery above
       after confirming the Student ID with trusted institutional records.
     </p>}
   </article>)}
 </section>;
}