import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createApp, type AppOptions } from "@/app";

/** Tests assert on the JSON themselves, so its type is left open. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TestResponse = Omit<Response, "json"> & { json(): Promise<any> };

/** Starts the real Express app on a random port (no fixed port, nothing else running). */
export async function startApi(options: AppOptions = {}) {
  const app = createApp(options);
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${port}`;
  return {
    url,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    /** fetch against the API; JSON bodies are serialised for you. */
    request(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<TestResponse> {
      const { method = "GET", body, headers = {} } = init;
      return fetch(url + path, {
        method,
        headers: body === undefined ? headers : { "content-type": "application/json", ...headers },
        body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
      });
    },
  };
}

/** Collects after-response work so a test can run it when it wants. */
export function capturedBackground() {
  const tasks: (() => Promise<unknown>)[] = [];
  return { tasks, run: (task: () => Promise<unknown>) => void tasks.push(task) };
}
