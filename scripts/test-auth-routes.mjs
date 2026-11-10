/** Isolated auth regression: real Next/SSR auth code, local Auth/REST fixtures, no hosted writes.
 * Install optional Playwright 1.56.1 + Chromium, or set CYPHERNOTES_PLAYWRIGHT_MODULE.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { writeFile, readFile, readdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { tmpdir } from "node:os";

const origin = "http://127.0.0.1:3192",
  api = "http://127.0.0.1:3193";
const ids = {
  admin: "10000000-0000-4000-8000-000000000001",
  contributor: "10000000-0000-4000-8000-000000000002",
  peer: "10000000-0000-4000-8000-000000000003",
  student: "10000000-0000-4000-8000-000000000004",
};
const noteId = "40000000-0000-4000-8000-000000000001";
const subject = {
  id: "30000000-0000-4000-8000-000000000001",
  department_id: "20000000-0000-4000-8000-000000000001",
  semester: 1,
  name: "Programming",
  code: "CS101",
};
const department = {
  id: subject.department_id,
  name: "Computer Science",
  slug: "computer-science",
};
const note = {
  id: noteId,
  subject_id: subject.id,
  contributor_id: ids.contributor,
  title: "Fixture lecture",
  description: "UI regression fixture",
  tags: [],
  lecturer_names: [],
  contributor_name: "",
  status: "draft",
  updated_at: "2026-11-08T00:00:00Z",
};
const users = Object.fromEntries(
  Object.entries(ids).map(([role, id]) => [
    role,
    {
      id,
      email: `${role}@example.test`,
      aud: "authenticated",
      role: "authenticated",
      app_metadata: {},
      user_metadata: { role: "admin" },
      created_at: "2026-01-01T00:00:00Z",
    },
  ]),
);
const sessions = new Map();
const searches = [];
const contactMessages = [];
let rejectFirstContact = true;
let logouts = 0;
let studentGrant = false,
  studentEligible = false,
  studentOtpSpent = false;
const studentChallenge = "b1000000-0000-4000-8000-000000000001";
const brokerKey = "fixture-only-student-broker-key-minimum-32";
function session(role) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
      "base64url",
    ),
    Buffer.from(
      JSON.stringify({ sub: ids[role], exp, role: "authenticated" }),
    ).toString("base64url"),
    Buffer.from("fixture-signature").toString("base64url"),
  ].join(".");
  sessions.set(token, role);
  return {
    access_token: token,
    refresh_token: `fixture-refresh-${role}`,
    expires_in: 3600,
    expires_at: exp,
    token_type: "bearer",
    user: users[role],
  };
}
const fixture = createServer(async (req, res) => {
  const url = new URL(req.url, api);
  const role = sessions.get(req.headers.authorization?.replace(/^Bearer /, ""));
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Access-Control-Allow-Origin", "*");
  function json(body, status = 200) {
    res.statusCode = status;
    res.end(JSON.stringify(body));
  }
  function rows(data) {
    res.setHeader(
      "Content-Range",
      `0-${Math.max(0, data.length - 1)}/${data.length}`,
    );
    if (req.method === "HEAD") return res.end();
    return json(
      req.headers.accept?.includes("vnd.pgrst.object")
        ? (data[0] ?? null)
        : data,
    );
  }
  if (url.pathname === "/functions/v1/student-auth") {
    if (req.headers["x-student-broker-key"] !== brokerKey) return json({}, 401);
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body);
    if (input.op === "send") {
      studentEligible = input.studentId === "00001";
      studentOtpSpent = false;
      return json({
        challenge: studentChallenge,
        message:
          "If eligible, check the email used for your account or first registration.",
      });
    }
    if (
      input.op === "verify" &&
      input.challenge === studentChallenge &&
      input.code === "123456" &&
      studentEligible &&
      !studentOtpSpent
    ) {
      studentGrant = true;
      studentOtpSpent = true;
      return json({ session: session("student") });
    }
    if (input.op === "recover")
      return json({
        message:
          "If eligible, the team will review your request. No account details or email association have been changed.",
      });
    return json(
      { error: "Unable to verify. Check your code or request a new one." },
      400,
    );
  }
  if (url.pathname === "/rest/v1/rpc/admin_student_recovery_queue")
    return role === "admin" ? json([]) : json({}, 403);
  if (url.pathname === "/rest/v1/rpc/admin_student_status") {
    if (role !== "admin") return json({}, 403);
    return json({
      student_id: "TEST-ADMIN",
      student_name: "Synthetic Admin Review",
      field_code: "TEST",
      verified_email: null,
      email_verified_at: null,
      account_status: "unclaimed",
      claim_generation: 0,
      recovery_pending: false,
    });
  }
  if (url.pathname === "/rest/v1/rpc/admin_manage_student")
    return role === "admin" ? json(null) : json({}, 403);
  if (url.pathname === "/rest/v1/rpc/account_profile")
    return role && (role !== "student" || studentGrant)
      ? json({
          student_name:
            role === "student" ? "Example Student" : "Fixture Staff",
          student_id: role === "student" ? "TEST-001" : null,
          verified_email: users[role].email,
          account_status: "active",
          department: department.name,
          role: role === "peer" ? "contributor" : role,
          profile_id: ids[role],
          avatar_version: null,
        })
      : json({}, 403);
  if (url.pathname === "/rest/v1/rpc/my_applications")
    return json({ applications: [], events: [] });
  if (url.pathname === "/rest/v1/rpc/contributor_admin_list")
    return role === "admin"
      ? json({ applications: [], members: [] })
      : json({}, 403);
  if (url.pathname === "/rest/v1/rpc/contributor_directory")
    return json([
      {
        id: ids.contributor,
        name: "Fixture Contributor",
        avatar_version: null,
        notes: 2,
        departments: [department.name],
      },
    ]);
  if (url.pathname === "/rest/v1/rpc/contributor_leaderboards")
    return json([
      {
        id: department.id,
        name: department.name,
        leaders: [
          {
            id: ids.contributor,
            name: "Fixture Contributor",
            avatar_version: null,
            notes: 2,
            rank: 1,
          },
        ],
      },
    ]);
  if (url.pathname === "/rest/v1/rpc/current_student_profile")
    return json(
      role === "student" && studentGrant
        ? {
            student_name: "Example Student",
            student_id: "TEST-001",
            verified_email: "student@example.test",
            account_status: "active",
          }
        : null,
    );
  if (url.pathname === "/rest/v1/rpc/reader_lecturers")
    return json(subject.lecturer_names ?? []);
  if (url.pathname === "/rest/v1/rpc/student_reader_profile")
    return json(role === "student" && studentGrant ? "Example Student" : null);
  if (url.pathname === "/rest/v1/rpc/revoke_student_sessions") {
    studentGrant = false;
    return json(null);
  }
  if (url.pathname === "/auth/v1/token") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const kind = Object.keys(users).find((k) => users[k].email === input.email);
    return kind && input.password === "fixture-only-password"
      ? json(session(kind))
      : json({ msg: "Invalid credentials" }, 400);
  }
  if (url.pathname === "/auth/v1/user")
    return role ? json(users[role]) : json({ msg: "Invalid session" }, 401);
  if (url.pathname === "/auth/v1/logout") {
    logouts++;
    sessions.delete(req.headers.authorization?.replace(/^Bearer /, ""));
    return json({});
  }
  if (url.pathname === "/functions/v1/contact-intake") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body);
    if (rejectFirstContact) {
      rejectFirstContact = false;
      return json({ error: "Verification failed" }, 403);
    }
    if (input.elapsedMs < 3000) return json("invalid");
    if (contactMessages.filter((m) => m.email === input.email).length >= 3)
      return json({ result: "rate_limited" });
    contactMessages.push({
      id: "90000000-0000-4000-8000-000000000001",
      name: input.name,
      email: input.email,
      topic: input.topic,
      message: input.message,
      created_at: "2026-11-08T00:00:00Z",
      read_at: null,
    });
    return json({ result: "sent" });
  }
  if (url.pathname === "/rest/v1/contact_messages") {
    if (role !== "admin") return rows([]);
    const id = url.searchParams.get("id")?.replace(/^eq\./, "");
    if (req.method === "PATCH") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const input = JSON.parse(body);
      const item = contactMessages.find((m) => m.id === id);
      if (item) item.read_at = input.read_at;
    }
    if (req.method === "DELETE") {
      const index = contactMessages.findIndex((m) => m.id === id);
      return rows(index < 0 ? [] : contactMessages.splice(index, 1));
    }
    return rows(
      contactMessages.filter(
        (m) =>
          (!id || m.id === id) &&
          (url.searchParams.get("read_at") !== "is.null" || !m.read_at),
      ),
    );
  }
  if (url.pathname === "/rest/v1/staff_members")
    return rows(
      role && role !== "student"
        ? [{ role: role === "admin" ? "admin" : "contributor" }]
        : [],
    );
  if (url.pathname === "/rest/v1/departments") return rows([department]);
  if (url.pathname === "/rest/v1/subjects") return rows([subject]);
  if (url.pathname === "/rest/v1/notes") {
    const owner = url.searchParams.get("contributor_id");
    if (
      req.method === "PATCH" &&
      role &&
      (role === "admin" || ids[role] === note.contributor_id)
    ) {
      let body = "";
      for await (const chunk of req) body += chunk;
      const input = JSON.parse(body);
      for (const key of [
        "title",
        "description",
        "subject_id",
        "tags",
        "lecturer_names",
        "contributor_name",
      ])
        if (key in input) note[key] = input[key];
    }
    return rows(!owner || owner === `eq.${note.contributor_id}` ? [note] : []);
  }
  if (url.pathname === "/rest/v1/note_renders")
    return rows([
      {
        id: "50000000-0000-4000-8000-000000000001",
        state: "ready",
        page_count: 1,
      },
    ]);
  if (url.pathname.startsWith("/storage/v1/object/info/"))
    return json({
      name: "document.pdf",
      size: 100,
      contentType: "application/pdf",
      metadata: { size: 100, mimetype: "application/pdf" },
    });
  if (url.pathname === "/rest/v1/rpc/browse_published_notes") {
    let body = "";
    for await (const chunk of req) body += chunk;
    searches.push(JSON.parse(body || "{}"));
    return rows([
      {
        ...note,
        status: "published",
        department_name: department.name,
        subject_name: subject.name,
        subject_code: subject.code,
        semester: 1,
        total_count: 1,
      },
    ]);
  }
  if (url.pathname === "/functions/v1/note-media") {
    if (!role) return json({ error: "Unauthorized" }, 401);
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body);
    return json(
      input.op === "manifest"
        ? {
            title: note.title,
            description: note.description,
            pageCount: 1,
            pages: [{ page_number: 1, width: 1, height: 1 }],
          }
        : { url: api + "/page.png", expiresIn: 60 },
    );
  }
  if (url.pathname === "/font.woff2") {
    res.setHeader("Content-Type", "font/woff2");
    return res.end(fontBytes);
  }
  if (url.pathname === "/page.png") {
    res.setHeader("Content-Type", "image/png");
    return res.end(
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2ioAAAAASUVORK5CYII=",
        "base64",
      ),
    );
  }
  return json({ error: "Unexpected fixture request" }, 404);
});
await new Promise((resolve) => fixture.listen(3193, "127.0.0.1", resolve));
// Test-only Next font mock: use a real font from the prior production build.
// It avoids external Google network requests; application font declarations are untouched.
const fontDir = resolve(".next/static/media");
const fontFile = (await readdir(fontDir)).find((name) =>
  name.endsWith(".woff2"),
);
assert.ok(fontFile, "Run npm run build before this test");
const fontBytes = await readFile(resolve(fontDir, fontFile));
const temp = await mkdtemp(tmpdir() + "/cyphernotes-route-test-");
const mockPath = temp + "/fonts.cjs";
const css = (family) =>
  `@font-face { font-family: '${family}'; font-style: normal; font-weight: 100 900; src: url(${api}/font.woff2); }`;
await writeFile(
  mockPath,
  "module.exports = " +
    JSON.stringify({
      "https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap":
        css("Inter"),
      "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300..700&display=swap":
        css("Space Grotesk"),
    }) +
    ";",
);

const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3192",
  ],
  {
    env: {
      ...process.env,
      NEXT_FONT_GOOGLE_MOCKED_RESPONSES: mockPath,
      NEXT_PUBLIC_SUPABASE_URL: api,
      TURNSTILE_SITE_KEY: "fixture-public-site-key",
      STUDENT_OTP_ENABLED: "true",
      STUDENT_BROKER_KEY: brokerKey,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
        "sb_publishable_isolated_test_fixture",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let logs = "",
  browser;
const errors = [];
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Next dev start timeout")),
      30000,
    );
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => {
        logs += chunk;
        if (logs.includes("Ready in")) {
          clearTimeout(timer);
          resolve();
        }
      });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(Error(`Next exited ${code}`));
    });
  });
  if (process.env.CYPHERNOTES_TEST_BROWSER !== "1") {
    await checkHttp();
  } else {
    const { chromium } = await import(
      process.env.CYPHERNOTES_PLAYWRIGHT_MODULE || "playwright"
    );
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.route(
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
      (route) =>
        route.fulfill({
          contentType: "application/javascript",
          body: `window.turnstile={render:(el,options)=>{options.callback('fixture-verified-token');return 'widget-1';},remove:()=>{}};`,
        }),
    );
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    async function visit(path) {
      const response = await page.goto(origin + path, {
        waitUntil: "networkidle",
      });
      await page.waitForTimeout(150);
      assert.ok(
        !/blocking route|unstable value|hydration failed/i.test(
          await page.locator("body").innerText(),
        ),
        path,
      );
      return response;
    }
    async function login(role) {
      await visit("/login");
      await page.getByLabel("Email", { exact: true }).fill(users[role].email);
      await page
        .getByLabel("Password", { exact: true })
        .fill("fixture-only-password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.waitForURL(origin + (role === "admin" ? "/admin" : "/staff"));
      await page
        .getByRole("heading", {
          name: role === "admin" ? "Admin dashboard" : "Staff workspace",
          exact: true,
        })
        .waitFor();
    }
    async function logout() {
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await page.waitForURL(origin + "/login");
      await page.getByLabel("Password", { exact: true }).waitFor();
    }
    for (const [path, title] of [
      ["/about", "About CypherNotes"],
      ["/disclaimer", "Disclaimer"],
      ["/privacy", "Privacy notice"],
      ["/contact", "Contact the team"],
    ]) {
      await visit(path);
      assert.equal(
        await page.getByRole("heading", { name: title, exact: true }).count(),
        1,
      );
    }
    assert.ok(
      !(await page.locator("body").innerText()).includes(users.admin.email),
      "Admin email published",
    );
    await page.getByLabel("Name", { exact: true }).fill("Visitor <script>");
    await page
      .getByLabel("Email", { exact: true })
      .fill("visitor@example.test");
    await page
      .getByLabel("Message", { exact: true })
      .fill('Private contact fixture <script>alert("x")</script>.');
    await page.waitForTimeout(3100);
    await page
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Verification expired or failed" })
      .waitFor();
    assert.equal(
      await page.getByLabel("Name", { exact: true }).inputValue(),
      "Visitor <script>",
    );
    assert.equal(
      await page.getByLabel("Email", { exact: true }).inputValue(),
      "visitor@example.test",
    );
    assert.equal(
      await page.locator('textarea[name="message"]').inputValue(),
      'Private contact fixture <script>alert("x")</script>.',
    );
    assert.equal(contactMessages.length, 0);
    await page
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    await page
      .getByText("Your message has been received. Thank you.", { exact: true })
      .waitFor();
    assert.equal(contactMessages.length, 1);
    console.log("PASS static pages and anonymous contact Server Action");
    const paths = [
      "/admin",
      "/staff",
      "/staff/notes/new",
      `/staff/notes/${noteId}`,
      `/staff/notes/${noteId}/preview`,
    ];
    for (const path of [...paths, "/admin/messages"]) {
      await visit(path);
      assert.equal(new URL(page.url()).pathname, "/login");
    }
    console.log("PASS all five routes reject anonymous access");
    await login("admin");
    await visit("/admin/messages");
    await page
      .getByRole("heading", { name: "Contact inbox", exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByText('Private contact fixture <script>alert("x")</script>.', {
          exact: true,
        })
        .count(),
      1,
    );
    assert.equal(
      await page.locator("article script").count(),
      0,
      "Contact HTML executed",
    );
    await page.getByRole("button", { name: "Mark read", exact: true }).click();
    await page
      .getByRole("button", { name: "Mark unread", exact: true })
      .waitFor();
    assert.ok(contactMessages[0].read_at);
    await page
      .getByRole("button", { name: "Mark unread", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Mark read", exact: true })
      .waitFor();
    assert.equal(contactMessages[0].read_at, null);
    await page.getByRole("link", { name: "Unread", exact: true }).click();
    await page.waitForURL(
      (url) =>
        url.pathname === "/admin/messages" &&
        url.searchParams.get("status") === "unread",
    );
    await page
      .getByRole("button", { name: "Delete message", exact: true })
      .waitFor();
    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByRole("button", { name: "Delete message", exact: true })
      .click();
    await page
      .getByText("No messages on this page.", { exact: true })
      .waitFor();
    assert.equal(contactMessages.length, 0);
    console.log(
      "PASS admin inbox, escaped content, mark-read and confirmed delete",
    );

    for (const [path, heading] of paths.map((p, i) => [
      p,
      [
        "Admin dashboard",
        "Staff workspace",
        "Create a draft",
        "Fixture lecture",
        "Fixture lecture",
      ][i],
    ])) {
      const response = await visit(path);
      assert.match(
        response.headers()["cache-control"],
        /(?:^|, )no-store(?:,|$)/,
      );
      assert.equal(
        await page.getByRole("heading", { name: heading, exact: true }).count(),
        1,
        path,
      );
      console.log(`PASS authenticated ${path}`);
    }
    await visit("/staff");
    await logout();
    await visit("/admin");
    assert.equal(new URL(page.url()).pathname, "/login");
    await login("contributor");
    await visit("/admin/messages");
    assert.equal(new URL(page.url()).pathname, "/staff");

    await visit("/admin");
    assert.equal(new URL(page.url()).pathname, "/staff");
    await visit(`/staff/notes/${noteId}`);
    assert.equal(
      await page
        .getByRole("heading", { name: "Fixture lecture", exact: true })
        .count(),
      1,
    );
    await page.getByLabel(/^Contributor credit name/).fill("Fixture author");
    await page.getByLabel(/^Tags/).fill(" Loops, loops, Revision ");
    await page
      .getByRole("button", { name: "Save details", exact: true })
      .click();
    await page.getByText("Draft saved.", { exact: true }).waitFor();
    assert.deepEqual(note.tags, ["loops", "revision"]);
    assert.equal(note.contributor_name, "Fixture author");
    await visit(`/staff/notes/${noteId}`);
    assert.equal(
      await page.getByLabel(/^Tags/).inputValue(),
      "loops, revision",
    );
    console.log(
      "PASS tags normalize and persist through the real draft Server Action",
    );
    await visit("/staff");
    await logout();
    await login("peer");
    const peer = await visit(`/staff/notes/${noteId}`);
    assert.ok(
      peer.status() === 404 ||
        (await page.locator("body").innerText()).includes("404"),
    );
    assert.equal(
      await page
        .getByRole("heading", { name: "Fixture lecture", exact: true })
        .count(),
      0,
    );
    await visit("/staff");
    await logout();
    assert.ok(logouts >= 3, "Logout did not call Auth");
    console.log(
      "PASS login/logout, contributor admin denial and peer ownership denial",
    );
    // The student gate deliberately replaced anonymous homepage browsing.
    // Re-establish a reader session before checking educational card layouts.
    await visit("/");
    await page.waitForURL(origin + "/verify");
    await login("admin");
    await visit("/");
    const card = page.locator("article").first();
    assert.equal(
      await card.locator("p").first().innerText(),
      "Computer Science · CS101 · Semester 1",
    );
    assert.equal(
      (await card.innerText()).match(/Computer Science/g)?.length,
      1,
    );
    for (const width of [320, 375, 768]) {
      await page.setViewportSize({ width, height: 812 });
      for (const path of ["/", "/verify", "/recover", "/contact"]) {
        await visit(path);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          `${path} overflow at ${width}px`,
        );
      }
    }
    await page.setViewportSize({ width: 375, height: 812 });
    await visit("/");
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Mobile overflow",
    );
    const toggle = page.getByRole("button", { name: /theme|light|dark/i });
    if (await toggle.count()) await toggle.first().click();
    await visit("/browse");
    assert.equal(
      await page.locator("article p").first().innerText(),
      "Computer Science · CS101 · Semester 1",
    );
    const search = '"loop patterns" OR iteration -homework';
    await page
      .getByRole("searchbox", { name: "Search notes", exact: true })
      .fill(search);
    await page
      .getByRole("combobox", { name: "Sort by", exact: true })
      .selectOption("relevance");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.waitForURL(
      (url) =>
        url.pathname === "/browse" && url.searchParams.get("q") === search,
    );
    await page.getByText("Tags: loops · revision", { exact: true }).waitFor();
    assert.ok(
      searches.some(
        (input) => input.p_query === search && input.p_sort === "relevance",
      ),
    );
    assert.equal(
      await page
        .getByRole("combobox", { name: "Sort by", exact: true })
        .inputValue(),
      "relevance",
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Search mobile overflow",
    );
    console.log(
      "PASS full-text query controls, relevance selection, tags and narrow results layout",
    );
    const serious = errors.filter((e) => !/404 \(Not Found\)/.test(e));
    assert.deepEqual(serious, [], "Browser console/hydration errors");
    assert.ok(
      !/blocking-prerender-current-time|unstable value `Date.now\(\)`|Blocking Route|outside of <Suspense>/i.test(
        logs,
      ),
      "Blocking route in dev logs",
    );
    console.log(
      "PASS shared metadata, narrow layout, hydration and blocking-route checks",
    );
  }
} finally {
  if (process.env.CYPHERNOTES_TEST_LOG)
    await writeFile(process.env.CYPHERNOTES_TEST_LOG, logs);
  await browser?.close();
  child.kill("SIGTERM");
  fixture.closeAllConnections();
  await new Promise((resolve) => fixture.close(resolve));
  await rm(temp, { recursive: true, force: true });
}

async function checkHttp() {
  const jar = new Map();
  async function request(path, init = {}) {
    const response = await fetch(origin + path, {
      ...init,
      redirect: "manual",
      signal: AbortSignal.timeout(45000),
      headers: {
        cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "),
        origin,
        ...init.headers,
      },
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const i = pair.indexOf("=");
      if (pair.slice(i + 1)) jar.set(pair.slice(0, i), pair.slice(i + 1));
      else jar.delete(pair.slice(0, i));
    }
    const html = await response.text();
    assert.ok(
      !/blocking-prerender-current-time|unstable value `Date.now\(\)`/.test(
        html,
      ),
      path + " blocking prerender",
    );
    return { response, html };
  }
  function decode(value) {
    return value
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");
  }
  function fields(html) {
    const form = new FormData();
    for (const tag of html.match(/<input\b[^>]*>/g) ?? []) {
      const attrs = Object.fromEntries(
        [...tag.matchAll(/([\w:$-]+)="([^"]*)"/g)].map((m) => [
          m[1],
          decode(m[2]),
        ]),
      );
      if (attrs.type === "hidden" && attrs.name)
        form.append(attrs.name, attrs.value ?? "");
    }
    return form;
  }
  async function signIn(role) {
    const { html } = await request("/login");
    const body = fields(html);
    body.set("email", users[role].email);
    body.set("password", "fixture-only-password");
    const result = await request("/login", { method: "POST", body });
    assert.equal(
      result.response.status,
      303,
      `Login failed: ${result.html.slice(0, 120)}`,
    );
    assert.equal(
      result.response.headers.get("location"),
      role === "admin" ? "/admin" : "/staff",
    );
    assert.ok(
      [...jar.keys()].some((k) => k.includes("auth-token")),
      "Login did not set a session",
    );
  }
  async function signOut() {
    const { html } = await request("/staff");
    // Only the sign-out form, not any other action on the page.
    const markup = (html.match(/<form[^>]*>[\s\S]*?<\/form>/g) ?? []).find(
      (f) => f.includes("Sign out") && !f.includes("all devices"),
    );
    assert.ok(markup, "Sign-out form missing");
    const result = await request("/staff", {
      method: "POST",
      body: fields(markup),
    });
    assert.equal(result.response.status, 303);
    assert.equal(result.response.headers.get("location"), "/login");
    assert.ok(
      ![...jar.keys()].some((k) => k.includes("auth-token")),
      "Logout left a session cookie",
    );
  }
  const paths = [
    "/admin",
    "/staff",
    "/staff/notes/new",
    `/staff/notes/${noteId}`,
    `/staff/notes/${noteId}/preview`,
  ];
  function denied(result) {
    return (
      result.response.headers.get("location") === "/login" ||
      result.html.includes("url=/login") ||
      result.html.includes("NEXT_REDIRECT;replace;/login;")
    );
  }
  for (const path of paths)
    assert.ok(denied(await request(path)), path + " anonymous access");
  console.log("PASS five anonymous routes denied in development");
  await signIn("admin");
  assert.ok(
    (await request("/admin/contributors")).html.includes(
      "Contributor applications",
    ),
  );
  const markers = [
    "Admin dashboard",
    "Staff workspace",
    "Create a draft",
    "Private PDF",
    "Back to note",
  ];
  for (let i = 0; i < paths.length; i++) {
    const result = await request(paths[i]);
    assert.equal(result.response.status, 200);
    assert.match(
      result.response.headers.get("cache-control"),
      /(?:^|, )no-store(?:,|$)/,
    );
    assert.ok(
      result.html.includes(markers[i]),
      paths[i] + " did not render authenticated content",
    );
    console.log("PASS admin " + paths[i]);
  }
  const adminStudents = await request("/admin/students");
  assert.ok(adminStudents.html.includes("Student access and recovery"));
  const lookupForm = (
    adminStudents.html.match(/<form[^>]*>[\s\S]*?<\/form>/g) ?? []
  ).find((f) => f.includes("Look up status"));
  assert.ok(lookupForm);
  const lookupBody = fields(lookupForm);
  lookupBody.set("student_id", "TEST-ADMIN");
  const lookupResult = await request("/admin/students", {
    method: "POST",
    body: lookupBody,
  });
  assert.ok(lookupResult.html.includes("Synthetic Admin Review"));
  // Invoke the actual client-bound Server Action using Next's public wire encoder.
  // Lookup UI state is a Flight result, not a full rendered form in this HTTP runner.
  const manifest = JSON.parse(
    await readFile(".next/dev/server/server-reference-manifest.json", "utf8"),
  );
  const manageId = Object.entries(manifest.node).find(
    ([, entry]) =>
      entry.filename === "src/app/(site)/admin/students/actions.ts" &&
      entry.exportedName === "manageStudent",
  )?.[0];
  assert.ok(manageId);
  const { encodeReply } = await import(
    "next/dist/compiled/react-server-dom-webpack/client.node.js"
  );
  const managementBody = new FormData();
  managementBody.set("student_id", "TEST-ADMIN");
  managementBody.set("generation", "0");
  managementBody.set("operation", "suspend");
  managementBody.set("reason", "Synthetic administrator review");
  const managed = await request("/admin/students", {
    method: "POST",
    body: await encodeReply([{}, managementBody]),
    headers: { "Next-Action": manageId },
  });
  assert.ok(managed.html.includes("Student status updated"));
  console.log(
    "PASS administrator student status lookup and reviewed account action through real Server Actions (isolated RPC)",
  );
  await signOut();
  assert.ok(denied(await request("/admin")));
  await signIn("contributor");
  const deniedStudents = await request("/admin/students");
  assert.ok(
    deniedStudents.response.headers.get("location") === "/staff" ||
      deniedStudents.html.includes("url=/staff") ||
      deniedStudents.html.includes("NEXT_REDIRECT;replace;/staff;"),
  );
  assert.ok(!deniedStudents.html.includes("Synthetic Admin Review"));
  const admin = await request("/admin");
  assert.ok(
    admin.response.headers.get("location") === "/staff" ||
      admin.html.includes("url=/staff") ||
      admin.html.includes("NEXT_REDIRECT;replace;/staff;"),
  );
  assert.ok(
    (await request(`/staff/notes/${noteId}`)).html.includes("Private PDF"),
  );
  assert.ok(
    (await request(`/staff/notes/${noteId}/preview`)).html.includes(
      "Back to note",
    ),
  );
  await signOut();
  await signIn("peer");
  for (const path of [
    `/staff/notes/${noteId}`,
    `/staff/notes/${noteId}/preview`,
  ]) {
    const result = await request(path);
    assert.ok(
      result.response.status === 404 ||
        result.html.includes("NEXT_HTTP_ERROR_FALLBACK;404"),
    );
    assert.ok(
      !result.html.includes("Private PDF") &&
        !result.html.includes("Back to note"),
    );
  }
  await signOut();
  // Real progressive Server Actions and HttpOnly SSR cookies; Auth/mail/RPC are isolated fixtures.
  for (const path of [
    "/verify",
    "/recover",
    "/privacy",
    "/about",
    "/disclaimer",
    "/contact",
  ]) {
    const guest = await request(path);
    assert.equal(guest.response.status, 200, path);
    assert.ok(guest.html.includes("access-shell"), path + " isolated shell");
    assert.ok(
      !/<nav[ >]|<footer[ >]/.test(guest.html),
      path + " leaked site chrome",
    );
    assert.ok(
      !/class="[^"]*site-background/.test(guest.html),
      path + " mounted building artwork",
    );
    assert.ok(
      /<html[^>]*class="light"/.test(guest.html),
      "First visit must be light",
    );
    if (path === "/verify") {
      assert.ok(guest.html.includes("First time here? Register your email"));
      assert.ok(guest.html.includes('aria-expanded="false"'));
      assert.ok(
        !/<input[^>]*name="email"/.test(guest.html),
        "Collapsed registration email rendered",
      );
    }
  }
  console.log(
    "PASS isolated public support/verification shells, default light and hidden first-registration email",
  );
  const recoveryPage = await request("/recover");
  const recoveryBody = fields(recoveryPage.html);
  recoveryBody.set("student_id", "99999");
  recoveryBody.set("email", "requester@example.test");
  recoveryBody.set(
    "details",
    "Synthetic recovery explanation without personal data.",
  );
  const requestedRecovery = await request("/recover", {
    method: "POST",
    body: recoveryBody,
  });
  assert.ok(
    requestedRecovery.html.includes("If eligible, the team will review"),
  );
  console.log(
    "PASS public account-recovery request returns generic status (isolated broker)",
  );
  const verification = await request("/verify");
  const sendBody = fields(verification.html);
  sendBody.set("student_id", "00001");
  sendBody.set("email", "student@example.test");
  const sent = await request("/verify", { method: "POST", body: sendBody });
  assert.ok(
    sent.html.includes(
      "If eligible, check the email used for your account or first registration.",
    ),
  );
  assert.ok(
    sent.response.headers
      .getSetCookie()
      .some(
        (c) =>
          c.includes("cn-student-challenge") &&
          /HttpOnly/i.test(c) &&
          /SameSite=strict/i.test(c),
      ),
  );
  const otpForm = (sent.html.match(/<form[^>]*>[\s\S]*?<\/form>/g) ?? []).find(
    (f) => f.includes('name="code"'),
  );
  assert.ok(otpForm, "OTP entry did not appear after send");
  const wrong = fields(otpForm);
  wrong.set("code", "000000");
  const failed = await request("/verify", { method: "POST", body: wrong });
  assert.ok(failed.html.includes("Unable to verify"));
  // Verify retry persistence with a fresh page using the private challenge cookie.
  const retryPage = await request("/verify");
  const retryForm = (
    retryPage.html.match(/<form[^>]*>[\s\S]*?<\/form>/g) ?? []
  ).find((f) => f.includes('name="code"'));
  assert.ok(retryForm, "Failure hid OTP retry form");
  const correct = fields(retryForm);
  correct.set("code", "123456");
  const verified = await request("/verify", { method: "POST", body: correct });
  const verificationRedirect =
    verified.response.headers.get("location") ??
    verified.response.headers.get("x-action-redirect")?.split(";")[0];
  assert.equal(verificationRedirect, "/", "OTP did not establish session");
  assert.ok(
    !verified.html.includes("fixture-refresh-student"),
    "Session token in action body",
  );

  assert.ok(
    verified.response.headers
      .getSetCookie()
      .some((c) => c.includes("auth-token") && /HttpOnly/i.test(c)),
  );
  for (let visit = 0; visit < 2; visit++) {
    const home = await request("/");
    assert.equal(home.response.status, 200);
    assert.ok(home.html.includes("Assalamu Alaikum, Example Student!"));
    assert.ok(home.html.includes("Open profile"));
    assert.ok(
      home.html.includes("TEST-001") &&
        home.html.includes("student@example.test"),
    );
    assert.ok(
      /<section[^>]*hidden=""[^>]*role="dialog"/.test(home.html),
      "Profile must start closed",
    );
  }
  for (const [path, expected] of [
    ["/contributors", "The people behind your notes."],
    ["/profile", "Profile settings"],
    ["/profile/contribute", "Submit application"],
  ]) {
    const result = await request(path);
    assert.equal(result.response.status, 200);
    assert.ok(result.html.includes(expected), `${path} did not render`);
    assert.ok(
      !result.html.includes("Unable to load"),
      `${path} data load failed`,
    );
  }
  const deniedAdmin = await request("/admin/contributors");
  assert.ok(
    deniedAdmin.response.status === 307 || deniedAdmin.html.includes("/login"),
    "Student accessed admin contributor panel",
  );
  console.log(
    "PASS contributor directory, profile settings, application form and student/admin route boundaries (real Next HTTP, isolated fixtures)",
  );
  const studentHome = await request("/");
  const logoutForm = (
    studentHome.html.match(/<form[^>]*>[\s\S]*?<\/form>/g) ?? []
  ).find((f) => f.includes("Logout") && !f.includes("all devices"));
  assert.ok(logoutForm);
  const signedOut = await request("/", {
    method: "POST",
    body: fields(logoutForm),
  });
  assert.equal(signedOut.response.headers.get("location"), "/verify");
  assert.equal(studentGrant, false);
  assert.equal(
    (await request("/")).response.headers.get("location"),
    "/verify",
  );
  console.log(
    "PASS Student ID send, wrong OTP retry, verified session cookies, directory greeting, repeated visit and revocation/logout (isolated Auth/mail/RPC)",
  );
  assert.ok(logouts >= 3);
  assert.ok(
    !/blocking-prerender-current-time|unstable value `Date.now\(\)`|Blocking Route|outside of <Suspense>/i.test(
      logs,
    ),
    "Blocking route in development logs",
  );
  console.log(
    "PASS real login/logout Server Actions, admin/contributor guards, peer ownership and development blocking-route checks (isolated upstream fixtures)",
  );
}
