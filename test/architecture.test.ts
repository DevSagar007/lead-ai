/**
 * Guards the modular-monolith boundaries by reading import statements:
 *   app / proxy → workflows → modules → shared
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
/** Pure files: no DB, no server-only. Client components may import only these. */
const CLIENT_SAFE_FILES = new Set(["types", "rules"]);

type SourceFile = { file: string; imports: string[] };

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

const isClient = (file: string) => /^["']use client["']/.test(fs.readFileSync(path.join(SRC, file), "utf8"));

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
      .flatMap((f) => f.imports.filter((i) => /^@\/(server\/(modules|workflows)|app|components)\b/.test(i)).map((i) => `${f.file} → ${i}`));
    expect(bad).toEqual([]);
  });

  it("modules depend only on allowed modules, through their public files", () => {
    const bad: string[] = [];
    for (const f of files) {
      const self = moduleOf(f.file.replace(/\.tsx?$/, ""));
      if (!self) continue;
      for (const i of f.imports) {
        if (/^@\/(server\/workflows|app|components)\b/.test(i)) bad.push(`${f.file} → ${i} (modules must not depend on upper layers)`);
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

  it("client components import only client-safe module files", () => {
    const bad = files
      .filter((f) => isClient(f.file))
      .flatMap((f) =>
        f.imports
          .filter((i) => i.startsWith("@/server/"))
          .filter((i) => {
            const dep = moduleOf(i);
            return !dep || !CLIENT_SAFE_FILES.has(dep.file);
          })
          .map((i) => `${f.file} → ${i}`),
      );
    expect(bad).toEqual([]);
  });

  it("client-safe files stay pure (no DB, no server-only, no services)", () => {
    const bad = files
      .filter((f) => {
        const m = moduleOf(f.file.replace(/\.tsx?$/, ""));
        return m && CLIENT_SAFE_FILES.has(m.file);
      })
      .flatMap((f) =>
        f.imports
          .filter((i) => i === "server-only" || i === "@prisma/client" || i.startsWith("@/server/shared") || /\/(service|index)$/.test(i) || moduleOf(i)?.file === "")
          .map((i) => `${f.file} → ${i}`),
      );
    expect(bad).toEqual([]);
  });
});
