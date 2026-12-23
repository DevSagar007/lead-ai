/**
 * Guards the frontend's boundaries by reading its source: it is a separate app that reaches the
 * backend over HTTP only, and holds no server code or secrets.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "../src");
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

const all = walk(SRC).map((p) => path.relative(SRC, p).split(path.sep).join("/"));
const IMPORT_RE = /(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\s+["']([^"']+)["']/g;
const files = all.filter((f) => /\.tsx?$/.test(f)).map((file) => {
  const text = fs.readFileSync(path.join(SRC, file), "utf8");
  return { file, text, imports: [...text.matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2]) };
});
const isClient = (f: { text: string }) => /^["']use client["']/.test(f.text);
/** Uses React state/effects/router or DOM event handlers: only works in the browser. */
const needsBrowser = (f: { text: string }) =>
  /\buse(State|Effect|Router|Pathname|Reducer|Ref|ApiAction|RefreshWhile|Sidebar|IsMobile)\(|\bon(Click|Change|Submit|ValueChange)=/.test(f.text);
/** Generated shadcn/ui primitives: vendored code that sets its own directives. */
const isVendoredUi = (file: string) => file.startsWith("components/ui/");

describe("frontend app", () => {
  it("imports no backend code or server packages", () => {
    const bad = files.flatMap((f) => {
      return f.imports
        .filter((i) => {
          const outside = i.startsWith(".") && path.relative(SRC, path.resolve(SRC, path.dirname(f.file), i)).startsWith("..");
          return outside || /^(express|cors|@prisma\/|@anthropic-ai\/|node:)/.test(i);
        })
        .map((i) => `${f.file} → ${i}`);
    });
    expect(bad).toEqual([]);
  });

  it("reads only public configuration, so it needs no secrets", () => {
    const names = files.flatMap((f) => [...f.text.matchAll(/process\.env\.(\w+)/g)].map((m) => m[1]));
    expect([...new Set(names)]).toEqual(["NEXT_PUBLIC_API_URL"]);
  });

  it("calls the API only through lib/ and the login check in proxy.ts", () => {
    const callers = files.filter((f) => /\bfetch\(/.test(f.text)).map((f) => f.file).sort();
    expect(callers).toEqual(["lib/api.server.ts", "lib/api.ts", "proxy.ts"]);
  });

  it("keeps the pages' API client on the Next.js server", () => {
    expect(files.find((f) => f.file === "lib/api.server.ts")?.text).toMatch(/^import "server-only";$/m);
  });

  it("app/ holds only pages and layouts: no API routes", () => {
    const allowed = /^app\/(.*\/)?(page|layout|loading|error|not-found)\.tsx$|^app\/(globals\.css|favicon\.ico)$/;
    expect(all.filter((f) => f.startsWith("app/") && !allowed.test(f))).toEqual([]);
  });

  it('"use client" is only on components that need the browser, and on all of them', () => {
    const own = files.filter((f) => !isVendoredUi(f.file));
    expect(own.filter((f) => isClient(f) && (!f.file.startsWith("components/") || !needsBrowser(f))).map((f) => f.file)).toEqual([]);
    expect(own.filter((f) => f.file.startsWith("components/") && needsBrowser(f) && !isClient(f)).map((f) => f.file)).toEqual([]);
  });
});
