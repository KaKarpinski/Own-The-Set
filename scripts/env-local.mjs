// Zapisuje .env.local z danymi lokalnego Supabase (`supabase status`).
// Użycie: pnpm db:env (po `pnpm db:start`).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const raw = execFileSync("pnpm", ["exec", "supabase", "status", "-o", "json"], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
});
const status = JSON.parse(raw.slice(raw.indexOf("{")));

const values = {
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
};

const file = ".env.local";
const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n") : [];
for (const [key, value] of Object.entries(values)) {
  const line = `${key}=${value}`;
  const index = lines.findIndex((l) => l.startsWith(`${key}=`));
  if (index >= 0) lines[index] = line;
  else lines.splice(lines.length && lines.at(-1) === "" ? -1 : lines.length, 0, line);
}
writeFileSync(file, lines.join("\n").replace(/\n*$/, "\n"));
console.log(`Zapisano ${Object.keys(values).join(", ")} do ${file}`);
