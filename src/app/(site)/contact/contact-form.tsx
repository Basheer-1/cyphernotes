"use client";
import dynamic from "next/dynamic";
import { useActionState, useState } from "react";
import Link from "next/link";
import { sendContact } from "./actions";
import { contactTopics } from "@/lib/contact/validation";
const Turnstile = dynamic(
  () => import("@/components/ui/turnstile").then((m) => m.Turnstile),
  { ssr: false },
);
const field =
  "mt-2 min-h-11 w-full rounded-xl border border-line bg-background px-4 py-3 text-foreground";
export function ContactForm({
  startedAt,
  configured,
  siteKey,
  student,
  department,
}: {
  startedAt: number;
  configured: boolean;
  siteKey: string;
  student: boolean;
  department: string | null;
}) {
  const [state, action, pending] = useActionState(sendContact, {});
  const [active, setActive] = useState(false);
  const [verified, setVerified] = useState(false);
  // Controlled values survive React Server Action form resets on failed sends.
  const [values, setValues] = useState({
    name: "",
    email: "",
    topic: "question",
    subject: "",
    message: "",
  });
  return (
    <form
      action={action}
      onFocusCapture={() => setActive(true)}
      className="mt-6 space-y-5"
    >
      <div aria-live="polite" aria-atomic="true">
        {state.success && (
          <p role="status" className="text-accent">
            Your message has been received. Thank you.
          </p>
        )}
        {state.error && <p role="alert">{state.error}</p>}
        {!configured && <p>Contact verification is not configured yet.</p>}
      </div>
      {state.success ? (
        <a href="/contact" className="inline-block min-h-11 py-3 text-accent">
          Send another message
        </a>
      ) : (
        <fieldset
          disabled={pending || !configured}
          className="space-y-5 disabled:opacity-60"
        >
          <input type="hidden" name="started_at" value={startedAt} />
          <div className="hidden" aria-hidden="true">
            <label>
              Website
              <input
                name="website"
                tabIndex={-1}
                autoComplete="off"
                maxLength={255}
              />
            </label>
          </div>
          {!student && (
            <>
              <label className="block text-sm font-medium">
                Name
                <input
                  name="name"
                  value={values.name}
                  onChange={(event) =>
                    setValues({ ...values, name: event.target.value })
                  }
                  required
                  maxLength={80}
                  autoComplete="name"
                  className={field}
                />
              </label>
              <label className="block text-sm font-medium">
                Email
                <input
                  name="email"
                  value={values.email}
                  onChange={(event) =>
                    setValues({ ...values, email: event.target.value })
                  }
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  className={field}
                />
              </label>
            </>
          )}
          {student && (
            <div className="rounded-xl border border-line bg-surface-solid p-4 text-sm">
              <span className="text-muted">Department</span>
              <p className="mt-1 font-medium">{department || "Not specified"}</p>
            </div>
          )}
          <label className="block text-sm font-medium">
            Issue category
            <select
              name="topic"
              required
              value={values.topic}
              onChange={(event) =>
                setValues({ ...values, topic: event.target.value })
              }
              className={field}
            >
              {Object.entries(contactTopics).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {student && (
            <label className="block text-sm font-medium">
              Subject
              <input
                name="subject"
                value={values.subject}
                onChange={(event) =>
                  setValues({ ...values, subject: event.target.value })
                }
                required
                minLength={3}
                maxLength={160}
                className={field}
              />
            </label>
          )}
          <label className="block text-sm font-medium">
            Message
            <textarea
              name="message"
              value={values.message}
              onChange={(event) =>
                setValues({ ...values, message: event.target.value })
              }
              required
              minLength={10}
              maxLength={4000}
              rows={7}
              className={field}
              aria-describedby="message-help contact-privacy"
            />
          </label>
          <p id="message-help" className="text-sm text-muted">
            10–4,000 characters. Include the note link for corrections or
            takedown requests. Please do not send passwords or other sensitive
            information.
          </p>
          <p id="contact-privacy" className="text-sm text-muted">
            Your details are used to review and respond to your request. Read
            our{" "}
            <Link href="/privacy" className="text-accent">
              Privacy notice
            </Link>
            .
          </p>
          {siteKey && (
            <div className="min-h-16">
              {active ? (
                <Turnstile
                  siteKey={siteKey}
                  resetKey={state}
                  onVerified={setVerified}
                />
              ) : (
                <p className="text-sm text-muted">
                  Verification loads when you start filling the form.
                </p>
              )}
            </div>
          )}
          <button
            type="submit"
            disabled={!verified || pending}
            className="min-h-11 rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white"
          >
            {pending ? "Sending…" : "Send message"}
          </button>
        </fieldset>
      )}
    </form>
  );
}
