import { AuthDialog } from "./auth-dialog";

/** Server component so the broker release flag never needs a browser secret. */
export function AuthPrompt({ label, className, autoOpen = false, description }: { label: string; className?: string; autoOpen?: boolean; description?: string }) {
  return <AuthDialog label={label} className={className} autoOpen={autoOpen} description={description}
    enabled={process.env.STUDENT_OTP_ENABLED === "true" && Boolean(process.env.STUDENT_BROKER_KEY)} />;
}
