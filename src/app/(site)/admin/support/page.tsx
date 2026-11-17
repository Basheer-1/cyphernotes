import { formatDateTimePK } from "@/lib/date-format";
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/staff/action-form";
import { reviewSupportClaim,manageSupportMethod,changeSupportVisibility } from "./actions";

export const metadata={title:"Support Payments — Admin",robots:{index:false,follow:false}};
type Method={id:string;label:string;recipient_name:string;payment_identifier:string;
 instructions:string;enabled:boolean;sort_order:number};
type Claim={id:string;payment_method:string;student_id:string|null;donor_name:string;
 department:string|null;guest_email:string|null;contact_phone:string|null;amount_pkr:number;
 transfer_reference:string;has_proof:boolean;donor_note:string;public_name:boolean;public_amount:boolean;
 status:string;submitted_at:string;reviewed_at:string|null;review_reason:string|null};
const input="mt-2 w-full rounded-xl border border-line bg-surface-solid px-4 py-3 text-foreground";
async function Dashboard(){
 await requireAdmin();
 const db=await createClient();
 const {data,error}=await db.rpc("admin_support_dashboard");
 if(error) throw new Error("Unable to load private contribution records.");
 const methods=(data?.methods??[]) as Method[];
 const claims=(data?.claims??[]) as Claim[];
 return <main className="mx-auto max-w-6xl space-y-8 px-4 py-12">
   <section className="glass-panel p-6 sm:p-9">
     <Link href="/admin" className="text-sm text-accent">← Admin dashboard</Link>
     <h1 className="mt-4 font-heading text-3xl font-bold">SMIU Notes support payments</h1>
     <p className="mt-3 max-w-3xl leading-relaxed text-muted">
       This website records voluntary bank-transfer claims; it does not collect money.
       <strong> Never approve from a screenshot or reference number alone.</strong>
       Check amount and recipient account against actual received bank transactions. A receipt screenshot is not sufficient proof of payment.
       Records are private; public donor recognition is opt-in only.
     </p>
     <p className="mt-5 text-sm font-semibold">
       {claims.filter(c=>c.status==="pending").length} pending claims in the latest {claims.length} records.
     </p>
   </section>
   <section className="glass-panel space-y-5 p-6 sm:p-9">
     <h2 className="text-2xl font-bold">Bank transfer claims</h2>
     {!claims.length && <p className="text-muted">No payment claims submitted.</p>}
     {claims.map(c=><article key={c.id} className="space-y-4 rounded-xl border border-line bg-surface-solid p-5">
       <div className="flex flex-wrap items-start justify-between gap-3">
         <div><h3 className="break-words text-lg font-semibold">{c.donor_name}</h3>
           <p className="text-sm text-muted">{c.student_id? `Student ID: ${c.student_id}` :
             `Guest contact: ${c.contact_phone??c.guest_email??"Not provided"}`}</p>
           {c.department && <p className="text-xs text-muted">{c.department}</p>}
         </div>
         <p className="font-bold">PKR {Number(c.amount_pkr).toLocaleString("en-PK")}</p>
       </div>
       <dl className="grid gap-2 text-sm sm:grid-cols-2">
         <div><dt className="text-muted">Status</dt><dd className="capitalize font-medium">{c.status}</dd></div>
         <div><dt className="text-muted">Contact phone (private)</dt><dd>{c.contact_phone??"Not available"}</dd></div>
         <div><dt className="text-muted">Method</dt><dd>{c.payment_method}</dd></div>
         <div><dt className="text-muted">Payment proof</dt><dd>{c.has_proof ?
           <a href={`/api/admin/support-receipt/${c.id}`} target="_blank" rel="noopener noreferrer"
             className="font-semibold text-accent underline">View private receipt</a> :
           "Legacy claim — reference only"}</dd></div>
         {!c.has_proof && <div><dt className="text-muted">Legacy transfer reference</dt><dd className="break-all font-mono">{c.transfer_reference}</dd></div>}
         <div><dt className="text-muted">Submitted</dt><dd>{formatDateTimePK(c.submitted_at)}</dd></div>
         <div><dt className="text-muted">Public name permission</dt><dd>{c.public_name?"Yes":"No"}</dd></div>
         <div><dt className="text-muted">Public amount permission</dt><dd>{c.public_amount?"Yes":"No"}</dd></div>
       </dl>
       {c.donor_note && <p className="whitespace-pre-wrap break-words text-sm text-muted">Message: {c.donor_note}</p>}
       {c.status==="verified" && (
         <details className="rounded-xl border border-line p-4">
           <summary className="cursor-pointer text-sm font-semibold text-accent">Manage public supporter recognition</summary>
           <p className="mt-3 text-xs text-muted">Use this after a confirmed supporter requests to hide their name or amount. Review consent before enabling public visibility.</p>
           <div className="mt-4">
             <ActionForm action={changeSupportVisibility} label="Save recognition settings"
               confirm="Update public supporter visibility? Confirm the donor's request before showing their name or amount.">
               <input type="hidden" name="id" value={c.id}/>
               <label className="flex items-start gap-3 text-sm">
                 <input type="checkbox" name="public_name" value="yes" defaultChecked={c.public_name} className="mt-1"/>
                 Show supporter name and department publicly
               </label>
               <label className="flex items-start gap-3 text-sm">
                 <input type="checkbox" name="public_amount" value="yes" defaultChecked={c.public_amount} className="mt-1"/>
                 Also show contribution amount and enter optional leaderboard (requires name)
               </label>
               <label className="block text-sm">Reason for changing consent
                 <input name="reason" minLength={8} maxLength={500} required className={input}/>
               </label>
             </ActionForm>
           </div>
         </details>
       )}
       {c.status==="pending" ? <ActionForm action={reviewSupportClaim} label="Record payment review"
         confirm="Only confirm payment after checking an independent bank statement or transaction record.">
         <input type="hidden" name="id" value={c.id}/>
         <label className="block text-sm">Decision
           <select name="decision" required className={input} defaultValue="">
             <option value="" disabled>Choose decision</option>
             <option value="verified">Verified — funds received in bank</option>
             <option value="rejected">Rejected — not confirmed</option>
           </select>
         </label>
         <label className="flex items-start gap-3 text-sm">
           <input type="checkbox" name="bank_checked" value="yes" className="mt-1"/>
           <span>I have independently checked the bank credit details. (Required to approve.)</span>
         </label>
         <label className="block text-sm">Reason / reconciliation note
           <textarea name="reason" required minLength={8} maxLength={500} rows={2}
             className={input} placeholder="Bank credit checked against transfer details / reason for rejection"/>
         </label>
       </ActionForm> :
       <p className="text-xs text-muted">Review outcome: {c.review_reason??"Recorded"}.
         No automatic re-review or double-credit is permitted.</p>}
     </article>)}
   </section>
   <section className="glass-panel space-y-5 p-6 sm:p-9">
     <h2 className="text-2xl font-bold">Payment methods</h2>
     <p className="text-sm leading-relaxed text-muted">
       Add, edit, reorder, enable or disable public payment methods without changing application code.
       Disabled methods remain attached to existing claim history. Always double-check beneficiary
       account details before publishing changes.
     </p>
     {methods.map(m=><details key={m.id} className="rounded-xl border border-line p-5">
       <summary className="cursor-pointer font-semibold">{m.label} — {m.enabled?"Enabled":"Disabled"}</summary>
       <div className="mt-4">
         <ActionForm action={manageSupportMethod} label="Save payment method"
           confirm="Publish these payment details? Incorrect details could send student transfers to the wrong recipient.">
           <input type="hidden" name="operation" value="update"/>
           <input type="hidden" name="id" value={m.id}/>
           <label className="block text-sm">Method label<input name="label" defaultValue={m.label} required className={input}/></label>
           <label className="block text-sm">Account beneficiary<input name="recipient" defaultValue={m.recipient_name} required className={input}/></label>
           <label className="block text-sm">Account / IBAN / payment identifier<input name="identifier" defaultValue={m.payment_identifier} required className={input}/></label>
           <label className="block text-sm">Instructions<textarea name="instructions" defaultValue={m.instructions} maxLength={700} rows={3} className={input}/></label>
           <label className="block text-sm">Display order<input name="order" type="number" min={-1000} max={1000} defaultValue={m.sort_order} className={input}/></label>
           <label className="flex items-center gap-3 text-sm">
             <input name="enabled" type="checkbox" value="yes" defaultChecked={m.enabled}/>Enabled for new transfers
           </label>
           <label className="block text-sm">Admin change reason<input name="reason" minLength={8} maxLength={500} required className={input}/></label>
         </ActionForm>
       </div>
     </details>)}
     <details className="rounded-xl border border-line p-5">
       <summary className="cursor-pointer font-semibold text-accent">Add another payment method</summary>
       <div className="mt-5">
         <ActionForm action={manageSupportMethod} label="Add payment method"
           confirm="Make a new bank account or wallet option available on the public support page?">
           <input type="hidden" name="operation" value="add"/>
           <label className="block text-sm">Method name<input name="label" required minLength={3} maxLength={100} className={input}/></label>
           <label className="block text-sm">Account beneficiary<input name="recipient" required minLength={3} maxLength={120} className={input}/></label>
           <label className="block text-sm">Payment identifier / IBAN / wallet number<input name="identifier" required minLength={5} maxLength={160} className={input}/></label>
           <label className="block text-sm">Payment instructions<textarea name="instructions" rows={3} maxLength={700} className={input}/></label>
           <label className="block text-sm">Sort order<input name="order" type="number" min={-1000} max={1000} defaultValue={10} className={input}/></label>
           <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="enabled" value="yes" defaultChecked/>Enable method</label>
           <label className="block text-sm">Admin reason<input name="reason" required minLength={8} maxLength={500} className={input}/></label>
         </ActionForm>
       </div>
     </details>
   </section>
 </main>;
}
export default function SupportAdminPage(){
 return <Suspense fallback={<p role="status" className="p-10 text-center">Loading private payment reviews…</p>}>
   <Dashboard/>
 </Suspense>;
}
