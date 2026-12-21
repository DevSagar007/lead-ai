/**
 * Guards the architecture by reading import statements.
 *
 * Client/server split:  src/client (browser) · src/server (server-only) · src/shared (pure, both)
 *                       src/app composes them (routing, pages, route handlers).
 * Server layering:      app / proxy → workflows → modules → server/shared
 * Modules talk to each other only through their public files (index.ts, types.ts),
 * and the module graph must stay acyclic. A failing test here means a new import
 * crossed a boundary.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src");
const MODULES = ["leads", "analysis", "notifications"] as const;
type Module = (typeof MODULES)[number];

/** Allowed module → module dependencies. Anything else is a boundary violation. */
const ALLOWED_MODULE_DEPS: Record<Module, Module[]> = {
  leads: [],
  analysis: ["leads"],
  notifications: [],
};

/** Files other layers may import from a module. */
const PUBLIC_FILES = new Set(["", "index", "types"]);
/** Packages that must never reach the browser bundle. */
const SERVER_PACKAGES = /^(server-only|@prisma\/client|@anthropic-ai\/sdk|node:)/;

/** Server entry points and files that hold secrets, the DB or an external SDK. */
const MUST_BE_SERVER_ONLY = [
  "server/shared/db.ts",
  "server/shared/env.ts",
  "server/shared/errors.ts",
  "server/shared/http.ts",
  "server/shared/security/guards.ts",
  ...MODULES.flatMap((m) => [`server/modules/${m}/index.ts`, `server/modules/${m}/service.ts`]),
  "server/modules/analysis/ai-client.ts",
  "server/modules/notifications/slack-client.ts",
];

type SourceFile = { file: string; imports: string[] };

function walkAll(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walkAll(p) : [p];
  });
}

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

const IMPORT_RE = /(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\s+["']([^"']+)["']/g;

/** Resolve an import to an "@/..." style path (no extension) so rules can match on it. */
function normalise(spec: string, fromFile: string): string {
  if (spec.startsWith(".")) {
    const abs = path.resolve(path.dirname(fromFile), spec);
    return "@/" + path.relative(SRC, abs).split(path.sep).join("/");
  }
  return spec;
}

const files: SourceFile[] = walk(SRC).map((file) => {
  const text = fs.readFileSync(file, "utf8");
  const imports = [...text.matchAll(IMPORT_RE)].map((m) => normalise(m[1] ?? m[2], file));
  return { file: path.relative(SRC, file).split(path.sep).join("/"), imports };
});

function moduleOf(p: string): { name: Module; file: string } | null {
  const m = /^(?:@\/)?server\/modules\/([^/]+)(?:\/([^/]+?))?(?:\.tsx?)?$/.exec(p);
  return m ? { name: m[1] as Module, file: m[2] ?? "" } : null;
}

const read = (file: string) => fs.readFileSync(path.join(SRC, file), "utf8");
const isClient = (file: string) => /^["']use client["']/.test(read(file));
/** Uses React state/effects/router or DOM event handlers: only works in the browser. */
const needsBrowser = (file: string) =>
  /\buse(State|Effect|Router|Pathname|Reducer|Ref|ApiAction|RefreshWhile|Sidebar|IsMobile)\(|\bon(Click|Change|Submit|ValueChange)=/.test(read(file));
/** Generated shadcn/ui primitives: vendored code that sets its own directives. */
const isVendoredUi = (file: string) => file.startsWith("client/components/ui/");

describe("architecture boundaries", () => {
  it("finds every module", () => {
    const found = fs.readdirSync(path.join(SRC, "server/modules")).sort();
    expect(found).toEqual([...MODULES].sort());
    for (const m of MODULES) {
      expect(fs.existsSync(path.join(SRC, `server/modules/${m}/index.ts`)), `${m}/index.ts`).toBe(true);
    }
  });

  it("shared code depends on no feature module, workflow or UI", () => {
    const bad = files
      .filter((f) => f.file.startsWith("server/shared/"))
      .flatMap((f) => f.imports.filter((i) => /^@\/(server\/(modules|workflows)|app|client)\b/.test(i)).map((i) => `${f.file} → ${i}`));
    expect(bad).toEqual([]);
  });

  it("modules depend only on allowed modules, through their public files", () => {
    const bad: string[] = [];
    for (const f of files) {
      const self = moduleOf(f.file.replace(/\.tsx?$/, ""));
      if (!self) continue;
      for (const i of f.imports) {
        if (/^@\/(server\/workflows|app|client)\b/.test(i)) bad.push(`${f.file} → ${i} (modules must not depend on upper layers)`);
        const dep = moduleOf(i);
        if (!dep || dep.name === self.name) continue;
        if (!ALLOWED_MODULE_DEPS[self.name].includes(dep.name)) bad.push(`${f.file} → ${i} (${self.name} may not depend on ${dep.name})`);
        else if (!PUBLIC_FILES.has(dep.file)) bad.push(`${f.file} → ${i} (use the module's index or types)`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("the allowed module graph has no cycles", () => {
    const visit = (m: Module, stack: Module[]): void => {
      if (stack.includes(m)) throw new Error(`cycle: ${[...stack, m].join(" → ")}`);
      for (const d of ALLOWED_MODULE_DEPS[m]) visit(d, [...stack, m]);
    };
    for (const m of MODULES) expect(() => visit(m, [])).not.toThrow();
  });

  it("workflows, routes and pages use modules through their public API", () => {
    const bad = files
      .filter((f) => !f.file.startsWith("server/") && !isClient(f.file))
      .concat(files.filter((f) => f.file.startsWith("server/workflows/")))
      .flatMap((f) =>
        f.imports
          .map((i) => ({ i, dep: moduleOf(i) }))
          .filter(({ dep }) => dep && !PUBLIC_FILES.has(dep.file))
          .map(({ i }) => `${f.file} → ${i}`),
      );
    expect(bad).toEqual([]);
  });

  it("route handlers contain no database access", () => {
    const bad = files
      .filter((f) => f.file.startsWith("app/api/"))
      .flatMap((f) => f.imports.filter((i) => i === "@/server/shared/db" || i === "@prisma/client").map((i) => `${f.file} → ${i}`));
    expect(bad).toEqual([]);
  });

  it("client code never imports server code or server packages", () => {
    const bad = files
      .filter((f) => f.file.startsWith("client/"))
      .flatMap((f) => f.imports.filter((i) => /^@\/(server|app)\b/.test(i) || SERVER_PACKAGES.test(i)).map((i) => `${f.file} → ${i}`));
    expect(bad).toEqual([]);
  });

  it("shared code is pure: no client, server, framework or Node imports", () => {
    const bad = files
      .filter((f) => f.file.startsWith("shared/"))
      .flatMap((f) =>
        f.imports
          .filter((i) => !i.startsWith("@/shared/") && !i.startsWith("."))
          .map((i) => `${f.file} → ${i}`),
      );
    expect(bad).toEqual([]);
  });

  it("server code never imports client or app code", () => {
    const bad = files
      .filter((f) => f.file.startsWith("server/"))
      .flatMap((f) => f.imports.filter((i) => /^@\/(client|app)\b/.test(i)).map((i) => `${f.file} → ${i}`));
    expect(bad).toEqual([]);
  });

  it("server entry points and SDK clients import server-only", () => {
    const missing = MUST_BE_SERVER_ONLY.filter((f) => !/^import "server-only";$/m.test(read(f)));
    expect(missing).toEqual([]);
  });

  it('"use client" lives only in src/client, on files that need the browser', () => {
    const misplaced = files.filter((f) => isClient(f.file) && !f.file.startsWith("client/")).map((f) => f.file);
    expect(misplaced).toEqual([]);
    const unneeded = files.filter((f) => isClient(f.file) && !isVendoredUi(f.file) && !needsBrowser(f.file)).map((f) => f.file);
    expect(unneeded).toEqual([]);
  });

  it("components that need the browser are marked \"use client\"", () => {
    // Hooks and lib files are only imported by client components, so they inherit the boundary.
    const unmarked = files
      .filter((f) => /^client\/(components|features)\/.*\.tsx$/.test(f.file) && !isVendoredUi(f.file) && needsBrowser(f.file) && !isClient(f.file))
      .map((f) => f.file);
    expect(unmarked).toEqual([]);
  });

  it("app/ holds only routing, pages and route handlers", () => {
    const allowed = /^app\/(.*\/)?(page|layout|route|loading|error|not-found)\.tsx?$|^app\/(globals\.css|favicon\.ico)$/;
    const all = walkAll(path.join(SRC, "app")).map((p) => path.relative(SRC, p).split(path.sep).join("/"));
    expect(all.filter((p) => !allowed.test(p))).toEqual([]);
  });
});
