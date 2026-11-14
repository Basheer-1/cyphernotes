import { ImageResponse } from "next/og";

export const alt = "SMIU Notes — Free educational notes for SMIU students";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Public, static-like share preview. No personal data or remote assets. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 84px",
          backgroundColor: "#121d29",
          color: "#f5f7f7",
          fontFamily: "Arial, sans-serif",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56, height: 56, borderRadius: 13,
              backgroundColor: "#356b84", display: "flex",
              alignItems: "center", justifyContent: "center",
              fontSize: 32, fontWeight: 800,
            }}
          >
            S
          </div>
          <div style={{ display: "flex", fontSize: 29, fontWeight: 700, letterSpacing: -1 }}>
            SMIU <span style={{ color: "#9cc9dd", marginLeft: 9 }}>Notes</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 23, maxWidth: 980 }}>
          <div style={{ color: "#9cc9dd", fontSize: 25, letterSpacing: 3, fontWeight: 700 }}>
            BUILT BY STUDENTS · FOR STUDENTS
          </div>
          <div style={{ fontSize: 73, lineHeight: 1.08, letterSpacing: -2, fontWeight: 800 }}>
            Your Notes, Simply Organized.
          </div>
          <div style={{ fontSize: 28, lineHeight: 1.45, color: "#d0e0e8" }}>
            Free course notes for Sindh Madressatul Islam University students.
          </div>
        </div>
        <div
          style={{
            display: "flex", justifyContent: "space-between",
            alignItems: "center", paddingTop: 26,
            borderTop: "2px solid #356b84",
            fontSize: 24, color: "#a7bac4",
          }}
        >
          <span>Independent student project · Unofficial</span>
          <span style={{ color: "#f5f7f7", fontWeight: 700 }}>smiunotes.com</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
