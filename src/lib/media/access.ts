import "server-only";
import { effectiveLecturers } from "@/lib/notes/lecturers";
import { getReader } from "@/lib/students/access";
import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { getOwnedNote } from "@/lib/notes/data";
import { UUID } from "@/lib/notes/validation";
export type Manifest = {
  title: string;
  description: string;
  pageCount: number;
  lecturer_names?: string[];
  contributor_name?: string;
  pages: { page_number: number; width: number; height: number }[];
};
export async function publicMedia(body: {
  op: "manifest" | "page";
  id: string;
  page?: number;
}) {
  const config = getSupabaseConfig();
  if (!config || !UUID.test(body.id)) return null;
  const reader = await getReader();
  if (!reader) return null;
  const {
    data: { session },
  } = await reader.db.auth.getSession();
  if (!session) return null;
  try {
    const response = await fetch(`${config.url}/functions/v1/note-media`, {
      method: "POST",
      headers: {
        apikey: config.key,
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 429 && body.op === "page") return { limited: true };
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
export async function staffManifest(id: string): Promise<Manifest | null> {
  const { db, note } = await getOwnedNote(id);
  const { data, error } = await db.functions.invoke("note-media", {
    body: { op: "manifest", id },
  });
  const { data: subject, error: subjectError } = await db
    .from("subjects")
    .select("lecturer_names")
    .eq("id", note.subject_id)
    .maybeSingle();
  return error || !data || subjectError || !subject
    ? null
    : {
        ...data,
        lecturer_names: effectiveLecturers(
          note.assigned_lecturer_names,
          subject.lecturer_names,
        ),
        contributor_name: note.contributor_name,
      };
}
export async function pageResponse(
  id: string,
  pageValue: string,
  preview = false,
) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };
  if (
    !UUID.test(id) ||
    !/^[1-9][0-9]?$/.test(pageValue) ||
    Number(pageValue) > 60
  )
    return NextResponse.json(
      { error: "Page not found" },
      { status: 404, headers },
    );
  if (!preview && !(await getReader()))
    return NextResponse.json(
      { error: "Verification required" },
      { status: 401, headers },
    );
  let result;
  if (preview) {
    const { db } = await getOwnedNote(id);
    const { data, error } = await db.functions.invoke("note-media", {
      body: { op: "page", id, page: Number(pageValue) },
    });
    result = error ? null : data;
  } else
    result = await publicMedia({ op: "page", id, page: Number(pageValue) });
  if (result?.limited)
    return NextResponse.json(
      { error: "Reader request limit reached. Retry in a minute." },
      { status: 429, headers: { ...headers, "Retry-After": "60" } },
    );
  return result?.url
    ? NextResponse.json(result, { headers })
    : NextResponse.json(
        { error: "Page not available" },
        { status: 404, headers },
      );
}
