import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UpdateApplyAction } from "../src/components/updates/update-apply-action.tsx";

const button = (props) => renderToStaticMarkup(React.createElement(UpdateApplyAction, {
  applicationUrl: "https://example.org/apply",
  today: "2026-11-22",
  ...props,
}));

test("active application on a website card links directly to its external application", () => {
  const html = button({ deadlineDate: "2026-11-23", compact: true });
  assert.match(html, /Apply Now/);
  assert.match(html, /href="https:\/\/example.org\/apply"/);
  assert.match(html, /target="_blank"/);
  assert.doesNotMatch(html, /disabled/);
});

test("deadline day itself remains available (Karachi calendar date)", () => {
  const html = button({ deadlineDate: "2026-11-22" });
  assert.match(html, /Apply Now/);
  assert.match(html, /href=/);
});

test("expired applications show disabled grey action and no clickable link", () => {
  const html = button({ deadlineDate: "2026-11-21" });
  assert.match(html, /<button/);
  assert.match(html, /disabled/);
  assert.match(html, /cursor-not-allowed/);
  assert.match(html, /Applications Closed/);
  assert.doesNotMatch(html, /href=/);
});

test("missing deadline does not silently expire an application", () => {
  const html = button({ deadlineDate: null });
  assert.match(html, /Apply Now/);
});

test("unsafe and missing application URLs never render an apply action", () => {
  const html = button({ applicationUrl: "javascript:alert(1)", deadlineDate: null });
  assert.equal(html, "");
  assert.equal(button({ applicationUrl: null, deadlineDate: null }), "");
});
