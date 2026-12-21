/**
 * Guards the architecture by reading import statements.
 *
 * Two processes:  Next.js frontend (src/app, src/client, src/proxy.ts)
 *                 Express API      (src/server)
 *                 src/shared is pure code both may use.
 * The frontend reaches the API over HTTP only, never by importing it.
 *
 * API layering:   server.ts → app.ts → workflows → modules → integrations → shared / config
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

/** Packages that must never reach the browser bundle. */
const SERVER_PACKAGES = /^(express|@prisma\/client|@anthropic-ai\/sdk|node:)/;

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
  const m = /^(?:@\/)?server\/modules\/([^/]+)(?:\/([^/]+?))?(?:\.tsx?)?$/.exec(p);
  return m ? { name: m[1] as Module, file: m[2] ?? "" } : null;
}

/** What other code may import from a module: its index or its types file. */
const isPublic = (dep: { name: Module; file: string }) =>
  dep.file === "" || dep.file === "index" || dep.file === `${PREFIX[dep.name]}.types`;

/** The role of a file inside a module, from its name: lead.service.ts → "service". */
const roleOf = (file: string) => /\.(routes|controller|service|repository|types|validation)\.ts$/.exec(file)?.[1];

const read = (file: string) => fs.readFileSync(path.join(SRC, file), "utf8");
const isClient = (file: string) => /^["']use client["']/.test(read(file));
/** Uses React state/effects/router or DOM event handlers: only works in the browser. */
const needsBrowser = (file: string) =>
  /\buse(State|Effect|Router|Pathname|Reducer|Ref|ApiAction|RefreshWhile|Sidebar|IsMobile)\(|\bon(Click|Change|Submit|ValueChange)=/.test(read(file));
/** Generated shadcn/ui primitives: vendored code that sets its own directives. */
const isVendoredUi = (file: string) => file.startsWith("client/components/ui/");

describe("API modules", () => {
  it("every module has routes, controller, service, types and a public index", () => {
    const found = fs.readdirSync(path.join(SRC, "server/modules")).sort();
    expect(found).toEqual([...MODULES].sort());
    for (const m of MODULES) {
      for (const part of ["index", `${PREFIX[m]}.routes`, `${PREFIX[m]}.controller`, `${PREFIX[m]}.service`, `${PREFIX[m]}.types`]) {
        expect(fs.existsSync(path.join(SRC, `server/modules/${m}/${part}.ts`)), `${m}/${part}.ts`).toBe(true);
      }
    }
  });

  it("modules depend only on allowed modules, through their public files", () => {
    const bad: string[] = [];
    for (const f of files) {
      const self = moduleOf(f.file);
      if (!self) continue;
      for (const i of f.imports) {
        if (/^@\/(server\/(workflows|app|server)|app|client)\b/.test(i)) bad.push(`${f.file} → ${i} (modules must not depend on upper layers)`);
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
    const outside = files.filter((f) => f.file.startsWith("server/") && !f.file.startsWith("server/modules/"));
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
      i === "express" || /\.(controller|types)$/.test(i) || i.startsWith("@/server/shared/middleware/");
    expect(violations(routes, (i) => !allowed(i))).toEqual([]);
  });

  it("controllers do no data access", () => {
    const controllers = files.filter((f) => roleOf(f.file) === "controller");
    expect(
      violations(controllers, (i) => /\.repository$/.test(i) || i.startsWith("@/server/shared/db") || i === "@prisma/client"),
    ).toEqual([]);
  });

  it("services and repositories know nothing about HTTP", () => {
    const inner = files.filter((f) => ["service", "repository"].includes(roleOf(f.file) ?? ""));
    expect(violations(inner, (i) => i === "express" || /\.(routes|controller)$/.test(i))).toEqual([]);
  });

  it("only repositories use the Prisma client", () => {
    const client = (i: string) => i === "@/server/shared/db/prisma";
    const allowed = (f: SourceFile) => roleOf(f.file) === "repository" || f.file === "server/server.ts";
    expect(violations(files.filter((f) => !allowed(f)), client)).toEqual([]);
    // Elsewhere only Prisma's generated types and error helpers, never queries.
    const prismaPkg = files.filter(
      (f) => !["repository", "types"].includes(roleOf(f.file) ?? "") && !f.file.startsWith("server/shared/db/"),
    );
    expect(violations(prismaPkg, (i) => i === "@prisma/client")).toEqual([]);
  });

  it("external SDKs are used only inside integrations", () => {
    const outside = files.filter((f) => !f.file.startsWith("server/integrations/"));
    expect(violations(outside, (i) => i.startsWith("@anthropic-ai/sdk"))).toEqual([]);
    const callsSlack = outside.filter((f) => /slack\.com\/api/.test(read(f.file))).map((f) => f.file);
    expect(callsSlack).toEqual([]);
  });

  it("integrations, shared code and config depend on no module, workflow or app", () => {
    const lower = [...inDir("server/integrations/"), ...inDir("server/shared/"), ...inDir("server/config/")];
    expect(violations(lower, (i) => /^@\/(server\/(modules|workflows|app|server)|app|client)\b/.test(i))).toEqual([]);
  });

  it("only server.ts imports app.ts, and nothing imports server.ts", () => {
    const appImporters = files.filter((f) => f.imports.includes("@/server/app") && f.file !== "server/server.ts");
    expect(appImporters.map((f) => f.file)).toEqual([]);
    expect(files.filter((f) => f.imports.includes("@/server/server")).map((f) => f.file)).toEqual([]);
  });
});

describe("frontend / API split", () => {
  it("the frontend never imports API code or server packages: it talks to the API over HTTP", () => {
    const frontend = [...inDir("app/"), ...inDir("client/"), ...files.filter((f) => f.file === "proxy.ts")];
    expect(violations(frontend, (i) => /^@\/server\b/.test(i) || SERVER_PACKAGES.test(i))).toEqual([]);
  });

  it("the API never imports frontend code or Next.js", () => {
    expect(
      violations(inDir("server/"), (i) => /^@\/(client|app)\b/.test(i) || /^next(\/|$)/.test(i) || i === "server-only"),
    ).toEqual([]);
  });

  it("shared code is pure: no client, server, framework or Node imports", () => {
    expect(violations(inDir("shared/"), (i) => !i.startsWith("@/shared/") && !i.startsWith("."))).toEqual([]);
  });

  it("the pages' API client stays on the Next.js server", () => {
    expect(read("app/_lib/backend.ts")).toMatch(/^import "server-only";$/m);
  });

  it("client code never imports app code", () => {
    expect(violations(inDir("client/"), (i) => /^@\/app\b/.test(i))).toEqual([]);
  });

  it('"use client" lives only in src/client, on files that need the browser', () => {
    const misplaced = files.filter((f) => isClient(f.file) && !f.file.startsWith("client/")).map((f) => f.file);
    expect(misplaced).toEqual([]);
    const unneeded = files.filter((f) => isClient(f.file) && !isVendoredUi(f.file) && !needsBrowser(f.file)).map((f) => f.file);
    expect(unneeded).toEqual([]);
  });

  it('components that need the browser are marked "use client"', () => {
    // Hooks and lib files are only imported by client components, so they inherit the boundary.
    const unmarked = files
      .filter((f) => /^client\/(components|features)\/.*\.tsx$/.test(f.file) && !isVendoredUi(f.file) && needsBrowser(f.file) && !isClient(f.file))
      .map((f) => f.file);
    expect(unmarked).toEqual([]);
  });

  it("app/ holds only pages and layouts (no API routes) plus its private _lib", () => {
    const allowed = /^app\/(.*\/)?(page|layout|loading|error|not-found)\.tsx$|^app\/_lib\/[^/]+\.ts$|^app\/(globals\.css|favicon\.ico)$/;
    const all = walkAll(path.join(SRC, "app")).map((p) => path.relative(SRC, p).split(path.sep).join("/"));
    expect(all.filter((p) => !allowed.test(p))).toEqual([]);
  });
});
