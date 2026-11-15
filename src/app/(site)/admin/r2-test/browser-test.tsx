"use client";

import { useState } from "react";
import {
  finishR2BrowserUpload,
  inspectR2BrowserUpload,
  issueR2BrowserTicket,
} from "./actions";

const sample = "%PDF-1.4\n%SMIUNotes-browser-R2-probe\n%%EOF\n";

export function R2BrowserTest() {
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [succeeded, setSucceeded] = useState(false);

  async function run() {
    if (!window.confirm(
      "Run a browser-to-R2 presigned upload and download test with a tiny temporary object? Supabase remains primary, and no real notes are modified.",
    )) return;

    setWorking(true);
    setSucceeded(false);
    setMessage("Preparing a temporary private R2 upload…");

    let capability: { id: string; expiry: number; proof: string } | null = null;
    let problem: string | null = null;
    let readVerified = false;
    let cleanupVerified = false;
    let serverVerified = false;
    try {
      const ticket = await issueR2BrowserTicket();
      capability = { id: ticket.id, expiry: ticket.expiry, proof: ticket.proof };
      setMessage("Testing signed browser PUT (includes CORS preflight)…");
      const response = await fetch(ticket.url, {
        method: "PUT",
        headers: ticket.headers,
        body: new Blob([sample], { type: "application/pdf" }),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Signed browser upload rejected (HTTP " + response.status + ").");
      setMessage("Testing private browser GET and CORS…");
      const readUrl = await inspectR2BrowserUpload(capability);
      const readResponse = await fetch(readUrl, { method: "GET", cache: "no-store" });
      if (!readResponse.ok) throw new Error("Signed browser download rejected (HTTP " + readResponse.status + ").");
      readVerified = (await readResponse.text()) === sample;
      if (!readVerified) throw new Error("Downloaded file did not match the uploaded test bytes.");
    } catch (error) {
      problem = error instanceof Error ? error.message : "Browser test failed.";
    } finally {
      if (capability) {
        setMessage("Removing temporary test object…");
        try {
          const result = await finishR2BrowserUpload(capability);
          cleanupVerified = result.deleted;
          serverVerified = result.verified && result.provider === "supabase";
          if (!cleanupVerified) problem = "Temporary R2 object cleanup was not confirmed.";
          else if (!serverVerified && !problem) problem = "Server checksum did not match the browser upload.";
        } catch (error) {
          problem = "Cleanup could not be confirmed: " +
            (error instanceof Error ? error.message : "unknown server error");
        }
      }
      const success = !problem && readVerified && cleanupVerified && serverVerified;
      setSucceeded(success);
      setMessage(success
        ? "PASS: Browser PUT + preflight CORS, browser signed GET, server SHA-256, and R2 cleanup all succeeded. Supabase remains primary."
        : "NOT PASSED: " + (problem || "Browser test incomplete.") +
          (cleanupVerified ? " Temporary object was removed." : " Verify temporary-object cleanup before retrying."));
      setWorking(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface p-5">
      <h2 className="text-xl font-semibold">Browser CORS and signed upload test</h2>
      <p className="text-sm leading-relaxed text-muted">
        Uses this browser to upload and download a small, random, temporary object
        from your private R2 bucket. Server verifies the SHA-256 hash and removes it.
        No notes, student records, or provider settings are changed.
      </p>
      <button
        type="button"
        disabled={working}
        onClick={run}
        className="min-h-11 rounded-xl border border-line bg-surface-solid px-5 py-3 font-medium text-foreground disabled:opacity-60"
      >
        {working ? "Testing R2 browser connection…" : "Test browser upload and CORS"}
      </button>
      {message && (
        <p role="status" aria-live="polite"
          className={succeeded ? "text-sm text-accent" : "text-sm text-muted"}>
          {message}
        </p>
      )}
    </div>
  );
}
