import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { convertPdf } from "../src/lib/media/convert.ts";
import { webpDimensions } from "../supabase/functions/note-media/policy.ts";
// Node 24 in this test runner lacks the TypedArray helper available in current browsers.
if (!Uint8Array.prototype.toHex)
  Object.defineProperty(Uint8Array.prototype, "toHex", {
    value: function () {
      return Array.from(this, (b) => b.toString(16).padStart(2, "0")).join("");
    },
    configurable: true,
  });
const require = createRequire(import.meta.url);
const {
  createCanvas,
  DOMMatrix,
  ImageData,
  Path2D,
  loadImage,
} = require("@napi-rs/canvas");
globalThis.DOMMatrix = DOMMatrix;
globalThis.ImageData = ImageData;
globalThis.Path2D = Path2D;
function pdfFixture() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << >> >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << >> >>",
  ];
  let text = "%PDF-1.4\n",
    offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(text.length);
    text += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = text.length;
  text += "xref\n0 5\n0000000000 65535 f \n";
  for (const offset of offsets.slice(1))
    text += `${String(offset).padStart(10, "0")} 00000 n \n`;
  text += `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(text);
}
test("actual PDF.js renders every fixture page and produces bounded WebP images", async () => {
  const previous = globalThis.document;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, "canvas");
      const c = createCanvas(1, 1);
      c.toBlob = async (callback, type, quality) => {
        callback(
          new Blob([await c.encode("webp", Math.round(quality * 100))], {
            type,
          }),
        );
      };
      return c;
    },
  };
  const pages = [];
  let count = 0;
  try {
    await convertPdf(pdfFixture(), {
      signal: new AbortController().signal,
      begin: async (n, sha) => {
        count = n;
        assert.match(sha, /^[a-f0-9]{64}$/);
      },
      progress: () => {},
      page: async (n, blob) => {
        assert.equal(blob.type, "image/webp");
        const dimensions = webpDimensions(
          new Uint8Array(await blob.arrayBuffer()),
        );
        assert.ok(dimensions);
        assert.ok(blob.size <= 1048576);
        const image = await loadImage(Buffer.from(await blob.arrayBuffer()));
        const decoded = createCanvas(image.width, image.height);
        const context = decoded.getContext("2d");
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(
          0,
          0,
          image.width,
          image.height,
        ).data;
        assert.ok(
          pixels.some((value, index) => index % 4 !== 3 && value < 240),
          "Blank source page lost its burned-in watermark",
        );
        pages.push(n);
      },
    });
    assert.equal(count, 2);
    assert.deepEqual(pages, [1, 2]);
  } finally {
    globalThis.document = previous;
  }
});


test("read-only adaptive benchmark compares both profiles without upload or render writes", async () => {
  const previous = globalThis.document;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, "canvas");
      const c = createCanvas(1, 1);
      c.toBlob = async (cb, type, quality) =>
        cb(new Blob([await c.encode("webp", Math.round(quality * 100))], { type }));
      return c;
    },
  };
  try {
    let previews = 0;
    const stats = await convertPdf(pdfFixture(), {
      profile: "benchmark",
      signal: new AbortController().signal,
      progress: () => {},
      begin: async () => { throw Error("benchmark must not create render tickets"); },
      page: async () => { throw Error("benchmark must never upload pages"); },
      comparePage: (n, legacy, optimized) => {
        assert.equal(n, 1);
        assert.equal(legacy.type, "image/webp");
        assert.equal(optimized.type, "image/webp");
        previews++;
      },
    });
    assert.equal(stats.pages, 2);
    assert.ok(stats.originalBytes > 0);
    assert.ok(stats.legacyBytes > 0);
    assert.ok(stats.optimizedBytes <= stats.legacyBytes);
    assert.equal(previews, 1);
  } finally {
    globalThis.document = previous;
  }
});
