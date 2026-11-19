import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth/staff";
export const metadata = { title: "Sign in" };
async function SignIn() {
  const staff = await getStaff();
  return redirect(
    staff ? (staff.role === "admin" || staff.role === "university_admin" ? "/admin" : "/staff") : "/verify",
  );
}
export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <p className="p-8 text-center text-muted">
          Opening Student ID sign-in…
        </p>
      }
    >
      <SignIn />
    </Suspense>
  );
}
