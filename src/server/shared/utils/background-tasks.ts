/**
 * Runs work after the HTTP response is sent (the Express version of Next.js `after()`),
 * and remembers what is still running so a graceful shutdown can wait for it.
 *
 * This is NOT a queue: tasks live in memory. If the process crashes or is killed hard,
 * running tasks are lost (an analysis then stays PENDING until someone clicks Re-analyze).
 */
export class BackgroundTasks {
  private running = new Set<Promise<void>>();

  run(task: () => Promise<unknown>): void {
    const p: Promise<void> = new Promise<void>((resolve) => setImmediate(resolve))
      .then(task)
      .then(
        () => undefined,
        (err) => console.error("[background] task failed", err),
      )
      .finally(() => this.running.delete(p));
    this.running.add(p);
  }

  get size(): number {
    return this.running.size;
  }

  /** Waits for running tasks, up to timeoutMs. Returns how many were still running at the deadline. */
  async drain(timeoutMs: number): Promise<number> {
    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<void>((resolve) => (timer = setTimeout(resolve, timeoutMs)));
    await Promise.race([Promise.allSettled([...this.running]), deadline]);
    clearTimeout(timer);
    return this.running.size;
  }
}
