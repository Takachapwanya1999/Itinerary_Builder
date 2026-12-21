// Read the root-only bind mount before dropping privileges. Start a clean
// Node process without inheriting the root user's supplementary groups.
const process = require("node:process");
process.loadEnvFile("/run/secrets/chap-travel.env");
for (const key of ["DATABASE_URL", "AUTH_SECRET", "NEXT_PUBLIC_SITE_URL"]) {
  if (!process.env[key]) throw new Error("Missing " + key);
}
process.setgroups([]);
process.setgid("node");
process.setuid("node");
process.execve(process.execPath, [
  process.execPath, "node_modules/next/dist/bin/next", "start",
  "-H", "0.0.0.0", "-p", "3000",
], process.env);
