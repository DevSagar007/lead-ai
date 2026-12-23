/**
 * Guards the architecture by reading import statements.
 *
 * Layering: server.ts → app.ts → workflows → modules → integrations → shared / config
 * Inside a module: routes → controller → service → repository (only repositories touch Prisma).
 * Modules use each other only through public files (index.ts, <name>.types.ts) and the
 * module graph must stay acyclic. A failing test here means a new import crossed a boundary.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src");
const MODULES = ["leads", "analysis", "notifications"] as const;
type Module = (typeof MODULES)[number];

/** Prefix of each module's files (lead.routes.ts, analysis.service.ts, notification.types.ts…). */
const PREFIX: Record<Module, string> = { leads: "lead", analysis: "analysis", notifications: "notification" };

/** Allowed module → module dependencies. Anything else is a boundary violation. */
const ALLOWED_MODULE_DEPS: Record<Module, Module[]> = {
  leads: [],
  analysis: ["leads"],
  notifications: [],
};

type SourceFile = { file: string; imports: string[] };

function walkAll(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walkAll(p) : [p];
  });
}

const IMPORT_RE = /(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\s+["']([^"']+)["']/g;

/** Resolve an import to an "@/..." style path (no extension) so rules can match on it. */
function normalise(spec: string, fromFile: string): string {
  if (spec.startsWith(".")) {
    const abs = path.resolve(path.dirname(fromFile), spec);
    return "@/" + path.relative(SRC, abs).split(path.sep).join("/").replace(/\.tsx?$/, "");
  }
  return spec;
}

const files: SourceFile[] = walkAll(SRC)
  .filter((p) => /\.tsx?$/.test(p))
  .map((file) => {
    const text = fs.readFileSync(file, "utf8");
    const imports = [...text.matchAll(IMPORT_RE)].map((m) => normalise(m[1] ?? m[2], file));
    return { file: path.relative(SRC, file).split(path.sep).join("/"), imports };
  });

const inDir = (dir: string) => files.filter((f) => f.file.startsWith(dir));
const violations = (list: SourceFile[], bad: (i: string) => boolean) =>
  list.flatMap((f) => f.imports.filter(bad).map((i) => `${f.file} → ${i}`));

function moduleOf(p: string): { name: Module; file: string } | null {
  const m = /^(?:@\/)?modules\/([^/]+)(?:\/([^/]+?))?(?:\.tsx?)?$/.exec(p);
  return m ? { name: m[1] as Module, file: m[2] ?? "" } : null;
}

/** What other code may import from a module: its index or its types file. */
const isPublic = (dep: { name: Module; file: string }) =>
  dep.file === "" || dep.file === "index" || dep.file === `${PREFIX[dep.name]}.types`;

/** The role of a file inside a module, from its name: lead.service.ts → "service". */
const roleOf = (file: string) => /\.(routes|controller|service|repository|types|validation)\.ts$/.exec(file)?.[1];

const read = (file: string) => fs.readFileSync(path.join(SRC, file), "utf8");

describe("API modules", () => {
  it("every module has routes, controller, service, types and a public index", () => {
    const found = fs.readdirSync(path.join(SRC, "modules")).sort();
    expect(found).toEqual([...MODULES].sort());
    for (const m of MODULES) {
      for (const part of ["index", `${PREFIX[m]}.routes`, `${PREFIX[m]}.controller`, `${PREFIX[m]}.service`, `${PREFIX[m]}.types`]) {
        expect(fs.existsSync(path.join(SRC, `modules/${m}/${part}.ts`)), `${m}/${part}.ts`).toBe(true);
      }
    }
  });

  it("modules depend only on allowed modules, through their public files", () => {
    const bad: string[] = [];
    for (const f of files) {
      const self = moduleOf(f.file);
      if (!self) continue;
      for (const i of f.imports) {
        if (/^@\/(workflows|app|server)\b/.test(i)) bad.push(`${f.file} → ${i} (modules must not depend on upper layers)`);
        const dep = moduleOf(i);
        if (!dep || dep.name === self.name) continue;
        if (!ALLOWED_MODULE_DEPS[self.name].includes(dep.name)) bad.push(`${f.file} → ${i} (${self.name} may not depend on ${dep.name})`);
        else if (!isPublic(dep)) bad.push(`${f.file} → ${i} (use the module's index or types)`);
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

  it("app.ts, server.ts and workflows use modules only through their public API", () => {
    const outside = files.filter((f) => !f.file.startsWith("modules/"));
    expect(
      violations(outside, (i) => {
        const d = moduleOf(i);
        return Boolean(d && !isPublic(d));
      }),
    ).toEqual([]);
  });

  it("routes import only their controller and middleware", () => {
    const routes = files.filter((f) => roleOf(f.file) === "routes");
    expect(routes.length).toBe(MODULES.length);
    const allowed = (i: string) =>
      i === "express" || /\.(controller|types)$/.test(i) || i.startsWith("@/shared/middleware/");
    expect(violations(routes, (i) => !allowed(i))).toEqual([]);
  });

  it("controllers do no data access", () => {
    const controllers = files.filter((f) => roleOf(f.file) === "controller");
    expect(
      violations(controllers, (i) => /\.repository$/.test(i) || i.startsWith("@/shared/db") || i === "@prisma/client"),
    ).toEqual([]);
  });

  it("services and repositories know nothing about HTTP", () => {
    const inner = files.filter((f) => ["service", "repository"].includes(roleOf(f.file) ?? ""));
    expect(violations(inner, (i) => i === "express" || /\.(routes|controller)$/.test(i))).toEqual([]);
  });

  it("only repositories use the Prisma client", () => {
    const client = (i: string) => i === "@/shared/db/prisma";
    const allowed = (f: SourceFile) => roleOf(f.file) === "repository" || f.file === "server.ts";
    expect(violations(files.filter((f) => !allowed(f)), client)).toEqual([]);
    // Elsewhere only Prisma's generated types and error helpers, never queries.
    const prismaPkg = files.filter(
      (f) => !["repository", "types"].includes(roleOf(f.file) ?? "") && !f.file.startsWith("shared/db/"),
    );
    expect(violations(prismaPkg, (i) => i === "@prisma/client")).toEqual([]);
  });

  it("external SDKs are used only inside integrations", () => {
    const outside = files.filter((f) => !f.file.startsWith("integrations/"));
    expect(violations(outside, (i) => i.startsWith("@anthropic-ai/sdk"))).toEqual([]);
    const callsSlack = outside.filter((f) => /slack\.com\/api/.test(read(f.file))).map((f) => f.file);
    expect(callsSlack).toEqual([]);
  });

  it("integrations, shared code and config depend on no module, workflow or app", () => {
    const lower = [...inDir("integrations/"), ...inDir("shared/"), ...inDir("config/")];
    expect(violations(lower, (i) => /^@\/(modules|workflows|app|server)\b/.test(i))).toEqual([]);
  });

  it("only server.ts imports app.ts, and nothing imports server.ts", () => {
    const appImporters = files.filter((f) => f.imports.includes("@/app") && f.file !== "server.ts");
    expect(appImporters.map((f) => f.file)).toEqual([]);
    expect(files.filter((f) => f.imports.includes("@/server")).map((f) => f.file)).toEqual([]);
  });
});

describe("backend app", () => {
  it("contains no frontend: no React, Next.js or JSX, and no import outside this package", () => {
    expect(violations(files, (i) => /^(react|react-dom|next|server-only)(\/|$)/.test(i) || i.startsWith("@/.."))).toEqual([]);
    expect(files.filter((f) => f.file.endsWith(".tsx"))).toEqual([]);
  });
});
