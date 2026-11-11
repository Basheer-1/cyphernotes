"use client";
import { useActionState } from "react";
import { lookupStudent, manageStudent, type LookupState } from "./actions";
import { ActionForm } from "@/components/staff/action-form";
import { inputClass } from "@/components/staff/fields";
export function StudentManagement() {
  const [state, action, pending] = useActionState(
    lookupStudent,
    {} as LookupState,
  );
  const record = state.record;
  return (
    <div className="space-y-6">
      <form action={action} className="flex flex-wrap items-end gap-4">
        <label className="min-w-0 flex-1">
          Exact Student ID
          <input
            name="student_id"
            required
            maxLength={32}
            className={inputClass}
          />
        </label>
        <button
          disabled={pending}
          className="min-h-12 rounded-xl border border-line px-5 py-3"
        >
          {pending ? "Looking up…" : "Look up status"}
        </button>
      </form>
      <p role="status">{state.error}</p>
      {record && (
        <section className="space-y-5">
          <h2 className="break-words text-xl font-semibold">
            {record.student_name}
          </h2>
          <dl className="space-y-2 break-words text-sm">
            <div>
              <dt className="inline font-semibold">Student ID: </dt>
              <dd className="inline">{record.student_id}</dd>
            </div>
            <div>
              <dt className="inline font-semibold">Status: </dt>
              <dd className="inline">{record.account_status}</dd>
            </div>
            <div>
              <dt className="inline font-semibold">Verified email: </dt>
              <dd className="inline">
                {record.verified_email ?? "Not claimed"}
              </dd>
            </div>
            <div>
              <dt className="inline font-semibold">Verified at: </dt>
              <dd className="inline">
                {record.email_verified_at ?? "Not verified"}
              </dd>
            </div>
            <div>
              <dt className="inline font-semibold">Field code: </dt>
              <dd className="inline">{record.field_code ?? "Not supplied"}</dd>
            </div>
          </dl>
          {record.recovery_pending && (
            <p className="text-muted">
              Recovery is restricted to the admin-selected mailbox; it is not
              verified until OTP succeeds.
            </p>
          )}
          <ActionForm
            action={manageStudent}
            label="Apply reviewed account action"
            confirm="Apply this reviewed action? Current reader sessions and pending codes will be revoked."
          >
            <input type="hidden" name="student_id" value={record.student_id} />
            <input
              type="hidden"
              name="generation"
              value={record.claim_generation}
            />
            <label className="block">
              Action
              <select name="operation" className={inputClass}>
                <option value="suspend">Ban / suspend student access</option>
                <option value="reactivate">
                  Unban / reactivate verified or recovery account
                </option>
                <option value="release">Release Student ID for fresh registration (clears old personal activity)</option>
                <option value="reset">
                  Reset association and keep suspended
                </option>
                <option value="recover">
                  Change email (reset; OTP to admin-reviewed new email)
                </option>
              </select>
            </label>
            <label className="block">
              Reviewed recovery email (recovery only)
              <input
                name="recovery_email"
                type="email"
                maxLength={254}
                className={inputClass}
              />
            </label>
            <label className="block">
              Review reason
              <textarea
                name="reason"
                required
                minLength={5}
                maxLength={500}
                rows={3}
                className={inputClass}
              />
            </label>
            <p className="text-sm text-muted">
              Independently verify the requester first. Do not record passwords,
              OTPs or document details. Release clears the prior claimant’s bookmarks and hides their forum posts; it does not delete original Auth accounts or audit records. Reset preserves Auth users/notes and
              keeps claiming blocked. Recovery does not mark an email verified
              or send mail. Look up the record again after applying an action.
            </p>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
