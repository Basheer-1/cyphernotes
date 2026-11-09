import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFilters, browseUrl } from "../src/lib/browse/filters.ts";
test("search syntax survives URL encoding without becoming filter syntax", () => {
  const { filters, error } = parseFilters({
    q: "x&y / % ' OR true",
    semester: "1",
    sort: "title",
  });
  assert.equal(error, null);
  const url = new URL(browseUrl(filters, 3), "https://example.test");
  assert.equal(url.searchParams.get("q"), filters.q);
  assert.equal(url.searchParams.get("page"), "3");
  assert.equal(url.searchParams.get("semester"), "1");
  assert.equal(url.searchParams.get("sort"), "title");
});
test("invalid or repeated filters fail closed instead of broadening search", () => {
  for (const params of [
    { department: "bad" },
    { lecturer: ["One", "Two"] },
    { lecturer: "x".repeat(121) },
    { lecturer: "Bad\nname" },
    { subject: "not-uuid" },
    { q: ["one", "two"] },
    { q: "a".repeat(101) },
    { q: "\n" },
    { semester: "9" },
    { sort: "random" },
    { page: "-1" },
    { page: "1.2" },
    { page: "10000" },
  ])
    assert.ok(parseFilters(params).error, JSON.stringify(params));
});
test("GET form defaults reset pagination and whitespace is trimmed", () => {
  const { filters, error } = parseFilters({
    q: "  CS101  ",
    department: "20000000-0000-0000-0000-000000000001",
  });
  assert.equal(error, null);
  assert.equal(filters.q, "CS101");
  assert.equal(filters.page, 1);
  assert.ok(!browseUrl(filters).includes("page="));
});

test("note cards link to the reader without prefetching signed media", async () => {
  const React = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { NoteCards } = await import("../src/components/browse/note-cards.tsx");
  const html = renderToStaticMarkup(
    React.createElement(NoteCards, {
      notes: [
        {
          id: "40000000-0000-0000-0000-000000000002",
          title: "<script>unsafe</script>",
          description: "Lecture one",
          lecturer_names: ["Dr. A", "Mr. <B>"],
          contributor_name: "Student <Author>",
          subject_code: "CS101",
          subject_name: "Programming",
          semester: 1,
          department_name: "Computer Science",
        },
      ],
    }),
  );
  assert.ok(html.includes("/notes/40000000-0000-0000-0000-000000000002"));
  assert.ok(html.includes("CS101") && html.includes("Semester 1"));
  const top = html
    .match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1]
    .replace(/<!--.*?-->/g, "");
  assert.equal(top, "Computer Science · CS101 · Semester 1");
  assert.equal((html.match(/Computer Science/g) ?? []).length, 1);
  assert.ok(!html.includes("<script>unsafe</script>"));
  assert.ok(
    html.includes("Lecturers:") && html.includes("Dr. A · Mr. &lt;B&gt;"),
  );
  assert.ok(
    html.includes("Contributed by:") && html.includes("Student &lt;Author&gt;"),
  );
  assert.ok(
    !html.includes("<img") &&
      !html.includes("storage/v1") &&
      !html.includes("document.pdf"),
  );
});

test("search defaults to relevance and paging preserves an explicit recent order", () => {
  const initial = parseFilters({ q: "loops" }).filters;
  assert.equal(initial.sort, "relevance");
  const recent = { ...initial, sort: "recent" };
  const params = Object.fromEntries(
    new URL(browseUrl(recent, 2), "https://example.test").searchParams,
  );
  assert.equal(parseFilters(params).filters.sort, "recent");
  assert.equal(parseFilters(params).filters.page, 2);
});

test("combined lecturer filter survives pagination and escaping", () => {
  const { filters, error } = parseFilters({
    lecturer: " Dr. A & B ",
    semester: "2",
    subject: "20000000-0000-4000-8000-000000000001",
    department: "20000000-0000-4000-8000-000000000002",
    q: "loops",
  });
  assert.equal(error, null);
  const next = parseFilters(
    Object.fromEntries(
      new URL(browseUrl(filters, 2), "https://example.test").searchParams,
    ),
  );
  assert.deepEqual(next.filters, { ...filters, page: 2 });
});
