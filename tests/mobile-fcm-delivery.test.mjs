import assert from "node:assert/strict";
import test from "node:test";
import { buildPushMessage, parseFcmCredentials, sendFcmNotification } from "../src/lib/mobile-auth/fcm-delivery.ts";

test("FCM service account stays server-only and must match exact project", () => {
  assert.throws(() => parseFcmCredentials(undefined));
  const bad = Buffer.from(JSON.stringify({
    project_id: "different-project",
    client_email: "tester@different-project.iam.gserviceaccount.com",
    private_key: "-----BEGIN " + "PRIVATE KEY-----" + "\\ninvalid",
  })).toString("base64");
  assert.throws(() => parseFcmCredentials(bad));
});

test("FCM sends account/updates only and validates identifiers", () => {
  const item = buildPushMessage({
    token: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ123456",
    category: "verification",
    title: "Account verification",
    body: "Your account status changed.",
    notificationId: "7a16d25c-829f-4e67-8f51-9a26441cc0e9",
  });
  assert.equal(item.message.data.category, "verification");
  assert.equal(item.message.android.priority, "normal");
  assert.equal(item.message.android.notification.channel_id, "smiunotes_alerts");
  assert.throws(() => buildPushMessage({
    ...item.message.notification,
    category: "notes",
    token: item.message.token,
    notificationId: item.message.data.notificationId,
    title: "New notes",
    body: "New notes posted",
  }));
  assert.throws(() => buildPushMessage({
    token: "too-short", category: "updates", title: "A", body: "B",
    notificationId: item.message.data.notificationId,
  }));
});

test("FCM dispatch is disabled without explicit server-side approval", async () => {
  const original = process.env.MOBILE_PUSH_DELIVERY_ENABLED;
  delete process.env.MOBILE_PUSH_DELIVERY_ENABLED;
  let sent = false;
  try {
    await assert.rejects(() => sendFcmNotification("invalid", buildPushMessage({
      token: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ123456",
      category: "updates",
      title: "Exam update",
      body: "A new update is available.",
      notificationId: "7a16d25c-829f-4e67-8f51-9a26441cc0e9",
    }), async () => { sent = true; throw new Error("unexpected network"); }));
    assert.equal(sent, false);
  } finally {
    if (original === undefined) delete process.env.MOBILE_PUSH_DELIVERY_ENABLED;
    else process.env.MOBILE_PUSH_DELIVERY_ENABLED = original;
  }
});
