import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_PDF_BYTES,
  looksLikePdf,
  readNote,
  readDepartment,
  readSubject,
  readLecturerNames,
} from "../src/lib/notes/validation.ts";
const uuid = "40000000-0000-4000-8000-000000000001";
function form(data) {
  const f = new FormData();
  for (const [key, value] of Object.entries(data)) f.set(key, String(value));
  return f;
}
test("draft metadata rejects invalid subjects and oversized fields", () => {
  for (const values of [
    { title: "", subject_id: uuid },
    { title: "Test", subject_id: "../other-note" },
    { title: "x".repeat(201), subject_id: uuid },
    { title: "Test", subject_id: uuid, description: "x".repeat(4001) },
  ])
    assert.equal(readNote(form(values)), null);
  assert.deepEqual(
    readNote(
      form({ title: " Test ", subject_id: uuid, description: " Notes " }),
    ),
    {
      title: "Test",
      subjectId: uuid,
      description: "Notes",
      tags: [],
      contributorName: "",
      lecturerNames: [],
    },
  );
});
test("catalogue validation constrains slugs, semesters, department IDs and codes", () => {
  assert.equal(readDepartment(form({ name: "CS", slug: "UPPER CASE" })), null);
  assert.deepEqual(
    readDepartment(form({ name: " CS ", slug: "computer-science" })),
    { name: "CS", slug: "computer-science" },
  );
  for (const semester of ["0", "9", "1.5", "01", "1e0"])
    assert.equal(
      readSubject(
        form({ name: "Math", code: "M1", department_id: uuid, semester }),
      ),
      null,
    );
  assert.equal(
    readSubject(
      form({
        name: "Math",
        code: "x".repeat(33),
        department_id: uuid,
        semester: 1,
      }),
    ),
    null,
  );
  assert.ok(
    readSubject(
      form({ name: "Math", code: "M1", department_id: uuid, semester: 8 }),
    ),
  );
});
test("PDF format checks require a supported header, trailer and bounded content", () => {
  const bytes = (text) => new TextEncoder().encode(text);
  assert.ok(looksLikePdf(bytes("%PDF-1.7\nformat-test-fixture\n%%EOF")));
  assert.ok(looksLikePdf(bytes("%PDF-2.0\nformat-test-fixture\n%%EOF")));
  for (const value of [
    "",
    "not a pdf",
    "%PDF-1.7\nmissing trailer",
    "%PDF-9.0\nformat-test-fixture\n%%EOF",
  ])
    assert.equal(looksLikePdf(bytes(value)), false);
  const oversized = new Uint8Array(MAX_PDF_BYTES + 1);
  oversized.set(bytes("%PDF-1.7"));
  oversized.set(bytes("%%EOF"), oversized.length - 5);
  assert.equal(looksLikePdf(oversized), false);
});

test("tags normalize safely and reject oversized or controlled values", () => {
  assert.deepEqual(
    readNote(
      form({ title: "Test", subject_id: uuid, tags: " Loops, loops, Arrays " }),
    ).tags,
    ["loops", "arrays"],
  );
  for (const tags of [
    "a".repeat(33),
    Array.from({ length: 9 }, (_, i) => "tag" + i).join(","),
    "bad\nvalue",
    "a".repeat(271),
  ])
    assert.equal(
      readNote(form({ title: "Test", subject_id: uuid, tags })),
      null,
    );
});

test("subject lecturers support multiple names and note credits remain separate", () => {
  const base = { title: "Test", subject_id: uuid };
  const result = readNote(
    form({
      ...base,
      lecturer_names: "Dr. A; Mr. B; Dr. A",
      contributor_name: " Student Author ",
    }),
  );
  assert.deepEqual(
    readLecturerNames(form({ lecturer_names: "Dr. A; Mr. B; Dr. A" })),
    ["Dr. A", "Mr. B"],
  );
  assert.equal(result.contributorName, "Student Author");
  assert.deepEqual(result.lecturerNames, ["Dr. A", "Mr. B"]);
  const subject = readSubject(
    form({
      name: "CS",
      code: "CS1",
      department_id: uuid,
      semester: 1,
      lecturer_names: "Dr. One; Dr. Two",
    }),
  );
  assert.deepEqual(subject.lecturer_names, ["Dr. One", "Dr. Two"]);
  for (const lecturer_names of ["x".repeat(121), "A;B;C;D;E;F", "Bad\nname"])
    assert.equal(readLecturerNames(form({ lecturer_names })), null);
  for (const contributor_name of ["x".repeat(121), "Bad\tname"])
    assert.equal(readNote(form({ ...base, contributor_name })), null);
});
