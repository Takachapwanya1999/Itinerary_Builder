// Independent Windows check. Never forward local credentials to the monitored site.
import { readFileSync, writeFileSync, readdirSync, existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { setTimeout as pause } from "node:timers/promises";

const root = join(process.env.LOCALAPPDATA, "ChapTravel");
const state = join(root, "availability.json");
const origin = "https://travel.chaptech.tech";
const previous = existsSync(state) ? JSON.parse(readFileSync(state, "utf8")) : {};
const { CONTACT_EMAIL, RESEND_API_KEY, RESEND_FROM_EMAIL } =
  parseEnv(readFileSync(process.argv[2], "utf8"));
if (!CONTACT_EMAIL || !RESEND_API_KEY || !RESEND_FROM_EMAIL) throw Error("Missing mail settings");

async function probe(url, verify) {
  for (let i = 0; i < 3; i++) {
    try {
      const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(12000) });
      if (await verify(response)) return true;
    } catch { /* Retry transient connection and parsing errors. */ }
    if (i < 2) await pause(10000);
  }
  return false;
}

const checks = {
  "No successful scheduled GitHub check in two hours": probe(
    "https://api.github.com/repos/Takachapwanya1999/Itinerary_Builder/actions/workflows/uptime.yml/runs?event=schedule&per_page=10",
    async r => r.ok && (await r.json()).workflow_runs.some(run =>
      run.event === "schedule" && run.conclusion === "success" &&
      Date.parse(run.created_at) > Date.now() - 2 * 3600000),
  ),
  "Database readiness": probe(origin + "/api/health", async r => r.ok && (await r.json()).status === "ok"),
  "Sign-in page": probe(origin + "/signin", async r => r.ok && (await r.text()).includes("current-password")),
  "HTTP redirect": probe("http://travel.chaptech.tech/", r =>
    [301,302,307,308].includes(r.status) && r.headers.get("location") === origin + "/"),
};
const failures = [];
for (const [name, result] of Object.entries(checks)) if (!await result) failures.push(name);
const now = Date.now();
const copies = join(root, "Backups");
const fresh = existsSync(copies) && readdirSync(copies).some(name => {
  const match = /^chap-(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z\.dump\.gpg$/.exec(name);
  if (!match || !existsSync(join(copies, name + ".sha256"))) return false;
  const [, year, month, day, hour, minute, second] = match;
  const age = now - Date.UTC(year, month - 1, day, hour, minute, second);
  return age >= 0 && age < 36 * 3600000;
});
if (!fresh) failures.push("Windows backup older than 36 hours or missing");
const issue = failures.join(", ");
let notified = previous.notified || 0;
if (issue !== (previous.issue || "") || (issue && now - notified > 6 * 3600000)) {
  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: RESEND_FROM_EMAIL, to: [CONTACT_EMAIL],
      subject: "Chap Travel external check - " + (issue ? "Needs attention" : "Recovered"),
      text: origin + " checked from the Windows backup PC. " + (issue || "All checks passed."),
    }),
  });
  if (!sent.ok) throw Error("Alert delivery failed");
  notified = now;
}
writeFileSync(state + ".tmp", JSON.stringify({ checked: new Date(now), issue, notified }));
renameSync(state + ".tmp", state);
console.log(issue || "Public checks and backup freshness passed");
process.exitCode = issue ? 1 : 0;
