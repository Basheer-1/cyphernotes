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
export class MediaRequestError extends Error {
  constructor(public status: 429 | 503) {
    super(status === 429 ? "Reader request limit reached. Please retry shortly." : "Reader temporarily unavailable. Please retry shortly.");
  }
}
export async function publicMedia(body: {
  op: "manifest" | "page";
  id: string;
  page?: number;
}) {
  const config = getSupabaseConfig();
  if (!config || !UUID.test(body.id)) return null;
  const reader = await getReader();
  const session = reader ? (await reader.db.auth.getSession()).data.session : null;
  try {
    const response = await fetch(`${config.url}/functions/v1/note-media`, {
      method: "POST",
      headers: {
        apikey: config.key,
        "Content-Type": "application/json",
        ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 404) return null;
    if (response.status === 429) throw new MediaRequestError(429);
    if (!response.ok) throw new MediaRequestError(503);
    return await response.json();
  } catch (error) {
    if (error instanceof MediaRequestError) throw error;
    throw new MediaRequestError(503);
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
  let result;
  if (preview) {
    const { db } = await getOwnedNote(id);
    const { data, error } = await db.functions.invoke("note-media", {
      body: { op: "page", id, page: Number(pageValue) },
    });
    result = error ? null : data;
  } else {
    try {
      result = await publicMedia({ op: "page", id, page: Number(pageValue) });
    } catch (error) {
      if (!(error instanceof MediaRequestError)) throw error;
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: { ...headers, "Retry-After": "60" } },
      );
    }
  }
  return result?.url
    ? NextResponse.json(result, { headers })
    : NextResponse.json(
        { error: "Page not available" },
        { status: 404, headers },
      );
}

