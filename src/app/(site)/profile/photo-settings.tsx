"use client";
import { Avatar } from "@/components/ui/avatar";
import { ActionForm } from "@/components/staff/action-form";
import type { StudentProfile } from "@/lib/students/profile";
import { savePhoto, removePhoto } from "./photo-actions";
export function PhotoSettings({ profile: p }: { profile: StudentProfile }) {
  return (
    <section
      className="rounded-2xl border border-line p-5"
      aria-labelledby="photo-title"
    >
      <div className="mb-5 flex items-center gap-4">
        <Avatar
          name={p.student_name}
          id={p.profile_id}
          version={p.avatar_version}
          size={64}
        />
        <div>
          <h2 id="photo-title" className="font-semibold">
            Profile picture{" "}
            <span className="text-sm font-normal text-muted">(optional)</span>
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            JPEG, PNG or WebP · up to 2 MB. Your photo appears beside forum
            posts and your contributor profile.
          </p>
        </div>
      </div>
      <ActionForm
        action={savePhoto}
        label={p.avatar_version ? "Change picture" : "Save picture"}
      >
        <label className="block text-sm">
          Choose image
          <input
            type="file"
            name="photo"
            accept="image/jpeg,image/png,image/webp"
            required
            className="vip-input mt-2"
          />
        </label>
      </ActionForm>
      {p.avatar_version && (
        <div className="mt-5">
          <ActionForm action={removePhoto} label="Remove picture" />
        </div>
      )}
    </section>
  );
}
