"use client";
import { useActionState, useState } from "react";
import { submitSupportClaim } from "./actions";

export type SupportMethod = {
  id: string;
  label: string;
  recipient_name: string;
  payment_identifier: string;
  instructions: string;
};
const field = "mt-2 w-full rounded-xl border border-line bg-surface-solid px-4 py-3 text-foreground";
const suggestions = [50,100,250,500];
export function SupportForm({
  methods, student, name, department, savedPhone, signedIn, startedAt,
}: {
  methods: SupportMethod[];
  student: boolean;
  name: string | null;
  department: string | null;
  savedPhone: string | null;
  signedIn: boolean;
  startedAt: number;
}) {
  const [state,action,pending] = useActionState(submitSupportClaim,{});
  const [chosen,setChosen] = useState(methods[0]?.id ?? "");
  const [amount,setAmount] = useState("100");
  const [publicName,setPublicName] = useState(false);
  const initialPhone = savedPhone?.startsWith("+92") ? "0"+savedPhone.slice(3) : savedPhone ?? "";
  const [phone,setPhone] = useState(student ? initialPhone : "");
  const normalizePhone = (raw: string) => {
    const compact = raw.replace(/[\s()-]/g,"");
    return (/^\+923[0-9]{0,9}$/.test(compact) ? "0"+compact.slice(3) : compact).slice(0,11);
  };
  const method = methods.find(m=>m.id===chosen);
  return <div className="space-y-6">
    <div className="rounded-2xl border border-line bg-surface-solid p-5 sm:p-7">
      <h2 className="text-xl font-bold">1. Choose how you would like to support</h2>
      {!methods.length && <p role="alert" className="mt-3 text-muted">
        Payment methods are temporarily unavailable. Please check back later.
      </p>}
      {methods.length > 0 && <>
        <label className="mt-5 block text-sm font-medium">
          Available transfer method
          <select className={field} value={chosen} onChange={e=>setChosen(e.target.value)}>
            {methods.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
        <div className="mt-5 space-y-2 text-sm">
          <p className="font-semibold">{method?.label}</p>
          <p><span className="text-muted">Account beneficiary:</span> <strong>{method?.recipient_name}</strong></p>
          <p className="text-muted">Account / IBAN:</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 break-all rounded-lg border border-line bg-background p-3 font-mono text-sm">{method?.payment_identifier}</code>
            <button type="button" className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold"
              onClick={()=>{if(method)void navigator.clipboard.writeText(method.payment_identifier);}}>
              Copy
            </button>
          </div>
          {method?.instructions && <p className="text-muted">{method.instructions}</p>}
          <p className="rounded-xl border border-line p-4 leading-relaxed text-muted">
            Verify the beneficiary in your own banking app before transferring. The site cannot debit your account or confirm a transfer automatically.
          </p>
        </div>
      </>}
    </div>
    {signedIn && !student && <div role="alert" className="rounded-xl border border-line bg-surface-solid p-5 text-sm text-muted">
      Your Student Card must be verified before you can submit a support claim from this account.
      <a className="ml-1 font-semibold text-accent underline" href="/profile/verification">Complete verification</a>.
    </div>}
    {method && (!signedIn || student) && <form action={action} className="space-y-5 rounded-2xl border border-line bg-surface-solid p-5 sm:p-7">
      <h2 className="text-xl font-bold">2. Tell us about your transfer</h2>
      <p className="text-sm text-muted">
        Complete this form <strong>only after making a bank transfer.</strong> Claims are checked against bank records by the administrator.
        Your receipt is evidence for review, not confirmation of payment. The admin will independently check the bank credit.
      </p>
      <input type="hidden" name="method_id" value={chosen}/>
      <input type="hidden" name="started_at" value={startedAt}/>
      <div className="hidden" aria-hidden="true"><label>Website <input name="website" tabIndex={-1} autoComplete="off"/></label></div>
      <fieldset disabled={pending || Boolean(state.success)} className="space-y-5 disabled:opacity-65">
        <div>
          <p className="text-sm font-medium">Contribution amount (PKR)</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestions.map(value=><button type="button" key={value} onClick={()=>setAmount(String(value))}
              aria-pressed={amount===String(value)}
              className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${amount===String(value)?"border-accent bg-accent/10 text-accent":"border-line"}`}>
              Rs. {value}
            </button>)}
          </div>
          <label className="mt-3 block text-sm">Or enter any amount you are comfortable with
            <input type="number" name="amount" inputMode="decimal" min="1" max="1000000"
              step="0.01" required className={field} value={amount} onChange={e=>setAmount(e.target.value)}/>
          </label>
        </div>
        {!signedIn && <div className="rounded-xl border border-accent/20 bg-accent/5 p-4 text-sm">
          <p className="font-semibold">Already have a CypherNotes student account?</p>
          <p className="mt-1 text-muted">
            Sign in before submitting your contribution so it can be securely associated with your verified Student ID.
            Guest donations are also welcome, but we cannot identify linked student accounts from an unverified email address.
          </p>
          <a href="/login" className="mt-2 inline-flex min-h-10 items-center font-semibold text-accent underline">
            Sign in with Student ID
          </a>
        </div>}
        {student ? <div className="rounded-xl border border-line bg-background p-4 text-sm">
          <p className="font-semibold">Supporting as {name}</p>
          <p className="mt-1 text-muted">{department ?? "Department not listed"}</p>
          <p className="mt-2 text-xs text-muted">Your verified student identity comes from your account. You cannot edit it in this form.</p>
        </div> : <>
          <label className="block text-sm font-medium">Display name for payment review
            <input name="name" required minLength={2} maxLength={100} className={field} placeholder="Your name"/>
          </label>

        </>}
        <label className="block text-sm font-medium">Contact phone number (private)
          <input name="phone" type="tel" required pattern="03[0-9]{9}"
            maxLength={16} inputMode="numeric" autoComplete="tel-national" value={phone}
            onChange={event=>setPhone(normalizePhone(event.target.value))}
            className={field} placeholder="03001234567"/>
          <span className="mt-1 block text-xs text-muted">Enter your 11-digit mobile number starting with 03. Used only for this transfer claim; it will not change your student profile.</span>
        </label>
        <label className="block text-sm font-medium">Payment proof (screenshot or receipt)
          <input name="proof" type="file" required accept="image/jpeg,image/png,image/webp"
            className={field}/>
          <span className="mt-1 block text-xs text-muted">Upload a clear JPG, PNG or WebP image (2 KB–2.5 MB). Hide unrelated balances, full card/account numbers, passwords and OTPs before uploading. Your receipt is private and reviewed only by the admin.</span>
        </label>
        <label className="block text-sm font-medium">Message to the team (optional)
          <textarea name="note" maxLength={350} rows={3} className={field}
            placeholder="Leave blank if you do not want to add a message"/>
        </label>
        <div className="space-y-3 rounded-xl border border-line p-4">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="public_name" value="yes" checked={publicName}
              onChange={e=>setPublicName(e.target.checked)} className="mt-1"/>
            <span>Show {student?"my verified name and department":"my display name"} on the public Supporters Wall (optional).</span>
          </label>
          {publicName && <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="public_amount" value="yes" className="mt-1"/>
            <span>Also show my confirmed contribution amount and include me in the optional Top Supporters list.</span>
          </label>}
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent" value="yes" required className="mt-1"/>
          <span>I understand this is voluntary project support, not a purchase, charity/tax receipt or condition for accessing notes. My payment claim stays pending until an administrator checks the bank record.</span>
        </label>
        <button type="submit" className="min-h-12 w-full rounded-xl bg-accent-fill px-5 py-3 font-semibold text-white">
          {pending?"Submitting claim…":"I transferred — submit for review"}
        </button>
      </fieldset>
      <div aria-live="polite" aria-atomic="true">
        {state.error && <p role="alert" className="rounded-xl border border-line p-4 text-sm">{state.error}</p>}
        {state.success && <p role="status" className="rounded-xl border border-line p-4 text-sm text-accent">{state.success}</p>}
      </div>
    </form>}
  </div>;
}
