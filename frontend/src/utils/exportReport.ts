import type { ScanResult } from "../data/mockScans";

// Escapes text before putting it into HTML. Needed because cookie names,
// tracker names and policy summaries come from outside websites.
function esc(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const fmt = (s: number) => (s === -1 ? "N/A" : `${s}/100`);

function riskLabel(s: number): string {
  if (s === -1) return "Not available";
  if (s <= 35) return "Low Risk";
  if (s <= 65) return "Moderate Risk";
  return "High Risk";
}

function riskColor(s: number): string {
  if (s === -1) return "#6b7280";
  if (s <= 35) return "#15803d";
  if (s <= 65) return "#b45309";
  return "#b91c1c";
}

const sevColor: Record<string, string> = {
  low: "#15803d",
  medium: "#b45309",
  high: "#b91c1c",
};

function section(title: string, body: string): string {
  return `<section><h2>${esc(title)}</h2>${body}</section>`;
}

function note(text: string): string {
  return `<p class="note">${esc(text)}</p>`;
}

function buildHtml(data: ScanResult, displayUrl: string): string {
  const when = new Date().toLocaleString();

  // --- Behavior ---
  let behavior: string;
  if (data.behavioralScore === -1) {
    behavior = note(
      "Behavior couldn't be observed. This site blocked our automated browser, so we can't say what cookies, trackers or permissions it uses. That is not a sign the site is safe."
    );
  } else {
    const trackers = data.trackers.length
      ? `<table><tr><th>Company</th><th>Category</th><th>Severity</th></tr>${data.trackers
          .map(
            (t) =>
              `<tr><td>${esc(t.company)}</td><td>${esc(t.category)}</td><td style="color:${sevColor[t.severity]}">${esc(t.severity)}</td></tr>`
          )
          .join("")}</table>`
      : note("No tracking services detected.");

    const cookies = data.cookies.length
      ? `<table><tr><th>Name</th><th>Domain</th><th>Purpose</th><th>Severity</th></tr>${data.cookies
          .map(
            (c) =>
              `<tr><td>${esc(c.name)}</td><td>${esc(c.domain)}</td><td>${esc(c.purpose)}</td><td style="color:${sevColor[c.severity]}">${esc(c.severity)}</td></tr>`
          )
          .join("")}</table>`
      : note("No tracking cookies detected.");

    const perms = data.permissions.length
      ? `<table><tr><th>Permission</th><th>Status</th></tr>${data.permissions
          .map(
            (p) =>
              `<tr><td>${esc(p.name)}</td><td>${p.requested ? "Requested" : "Not requested"}</td></tr>`
          )
          .join("")}</table>`
      : note("No permission information available.");

    behavior =
      `<h3>Tracking services (${data.trackers.length})</h3>${trackers}` +
      `<h3>Cookies (${data.cookies.length})</h3>${cookies}` +
      `<h3>Permission requests</h3>${perms}`;
  }

  // --- Policy ---
  let policy: string;
  if (data.policyScore === -1) {
    policy = note(
      "Policy analysis unavailable. The privacy policy couldn't be found or analyzed for this scan."
    );
  } else {
    const segments = data.policySegments.length
      ? data.policySegments
          .map(
            (s) =>
              `<div class="seg"><strong>${esc(s.category)}</strong><p>${esc(s.summary)}</p></div>`
          )
          .join("")
      : note("No classified policy segments.");

    const missing = data.missingSections.length
      ? `<ul>${data.missingSections
          .map((m) => `<li>${esc(m.name)} <em>(${esc(m.level)})</em></li>`)
          .join("")}</ul>`
      : note("No critical sections appear to be missing.");

    const positives = data.positiveFindings.length
      ? `<ul>${data.positiveFindings.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>`
      : note("No notable positive disclosures identified.");

    policy =
      `<h3>Plain English summary</h3><p>${esc(data.plainEnglish)}</p>` +
      `<h3>Policy breakdown</h3>${segments}` +
      `<h3>Missing disclosures</h3>${missing}` +
      `<h3>Positive findings</h3>${positives}`;
  }

  // --- Recommendations ---
  const recs = data.recommendations.length
    ? data.recommendations
        .map(
          (r) =>
            `<div class="seg"><strong>${esc(r.title)}</strong> <em>(${esc(r.priority)} priority)</em><p>${esc(r.description)}</p></div>`
        )
        .join("")
    : note("No recommendations.");

  const notice = data.userNotice
    ? `<div class="notice">${esc(data.userNotice)}</div>`
    : "";

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>PrivAware report - ${esc(displayUrl)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; padding: 32px; font-size: 13px; line-height: 1.5; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  h2 { font-size: 16px; margin: 28px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #d1d5db; }
  h3 { font-size: 13px; margin: 16px 0 6px; }
  .meta { color: #6b7280; font-size: 12px; margin-bottom: 16px; }
  .notice { border: 1px solid #fcd34d; background: #fffbeb; color: #78350f; padding: 10px 12px; border-radius: 6px; margin: 12px 0; }
  .scores { display: flex; gap: 12px; margin: 12px 0; }
  .score { flex: 1; border: 1px solid #d1d5db; border-radius: 8px; padding: 12px; }
  .score .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7280; }
  .score .value { font-size: 28px; font-weight: bold; margin-top: 4px; }
  .score .risk { font-size: 12px; font-weight: bold; }
  table { width: 100%; border-collapse: collapse; margin: 4px 0 8px; }
  th, td { text-align: left; padding: 5px 8px; border-bottom: 1px solid #e5e7eb; font-size: 12px; }
  th { background: #f3f4f6; }
  .seg { margin: 8px 0; page-break-inside: avoid; }
  .seg p { margin: 2px 0 0; }
  .note { color: #4b5563; font-style: italic; margin: 4px 0; }
  ul { margin: 4px 0; padding-left: 20px; }
  .foot { margin-top: 32px; font-size: 11px; color: #6b7280; border-top: 1px solid #d1d5db; padding-top: 8px; }
</style>
</head>
<body>
  <h1>PrivAware privacy report</h1>
  <div class="meta">${esc(displayUrl)} &middot; Generated ${esc(when)}</div>
  ${notice}
  <div class="scores">
    <div class="score">
      <div class="label">Overall risk</div>
      <div class="value" style="color:${riskColor(data.overallScore)}">${fmt(data.overallScore)}</div>
      <div class="risk" style="color:${riskColor(data.overallScore)}">${riskLabel(data.overallScore)}</div>
    </div>
    <div class="score">
      <div class="label">Behavioral</div>
      <div class="value">${fmt(data.behavioralScore)}</div>
    </div>
    <div class="score">
      <div class="label">Policy</div>
      <div class="value">${fmt(data.policyScore)}</div>
    </div>
  </div>
  ${section("Behavior", behavior)}
  ${section("Privacy policy", policy)}
  ${section("Recommendations", recs)}
  <div class="foot">
    Lower scores are better. This report is an indicator only and is not legal advice.
  </div>
</body>
</html>`;
}

// Opens the report in a new tab and starts the print dialog.
// The user picks "Save as PDF" as the destination.
// Returns false if the browser blocked the new tab (pop-up blocker).
export function exportReportAsPdf(data: ScanResult, displayUrl: string): boolean {
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.write(buildHtml(data, displayUrl));
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
  return true;
}