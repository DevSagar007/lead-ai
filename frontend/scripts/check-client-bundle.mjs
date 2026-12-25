// Fails if server-only code reached the browser bundle. Run after `npm run build`.
// Looks in .next/static (everything the browser downloads) for markers of Prisma,
// the Anthropic SDK, the Slack client and server-side secret names.
import fs from "node:fs";
import path from "node:path";

const DIR = path.resolve(".next/static");
if (!fs.existsSync(DIR)) {
  console.error("No .next/static — run `npm run build` first.");
  process.exit(1);
}

const MARKERS = [
  ["Prisma client", /PrismaClient|@prisma\/client|prisma\.lead/],
  ["Anthropic SDK", /@anthropic-ai|api\.anthropic\.com|betaJSONSchemaOutputFormat/],
  ["Slack client", /slack\.com\/api|chat\.postMessage/],
  ["Secret env names", /ANTHROPIC_API_KEY|DASHBOARD_PASSWORD|DATABASE_URL/],
  ["server-only module", /This module cannot be imported from a Client Component/],
];

const walk = (d) =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

const files = walk(DIR).filter((f) => /\.(js|mjs|css|json)$/.test(f));
const found = [];
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  for (const [name, re] of MARKERS) if (re.test(text)) found.push(`${name}: ${path.relative(DIR, file)}`);
}

if (found.length) {
  console.error("Server code found in the browser bundle:\n  " + found.join("\n  "));
  process.exit(1);
}
console.log(`OK: ${files.length} browser files checked, no server code or secret names found.`);
