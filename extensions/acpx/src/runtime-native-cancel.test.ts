import assert from "node:assert/strict";
import { createDeferred } from "openclaw/plugin-sdk/extension-shared";
import { expect, it, vi } from "vitest";
import { observeWorkerTermination } from "./process-reaper.test-support.js";
import {
  makeEmptySessionStore,
  makeRuntime,
  makeTurn,
  runtimeProcessLifecycle,
} from "./runtime.test-support.js";

const sessionKey = "agent:main:harness:cold";
const worker = {
  pid: 101,
  startedAt: "2026-01-01T00:00:00.000Z",
  launchId: "launch",
  command: "fixture",
  args: [],
  cwd: "/tmp",
  scope: { kind: "runtime-session" as const, sessionKey },
};

function pendingSpawn() {
  const hook = createDeferred<void>();
  const fixture = makeRuntime(makeEmptySessionStore(), {
    processLifecycle: { onSpawned: () => hook.promise },
  });
  const lifecycle = runtimeProcessLifecycle(fixture.runtime);
  return { ...fixture, hook, lifecycle, spawning: lifecycle.onSpawned(worker) };
}

it.each(["exit", "rejection"] as const)(
  "forgets the worker on %s during spawn",
  async (disposition) => {
    const { runtime, lifecycle, spawning, hook } = pendingSpawn();
    if (disposition === "exit") {
      await lifecycle.onExit({ ...worker, exitCode: 0, signal: null, exitedAt: worker.startedAt });
      hook.resolve();
      await spawning;
    } else {
      hook.reject(new Error("admission rejected"));
      await expect(spawning).rejects.toThrow("admission rejected");
    }
    expect(runtime["liveWorkers"].has(worker.pid)).toBe(false);
  },
);

it.each(["pre-aborted", "cold start"] as const)(
  "reaps the worker published after a %s abort",
  async (phase) => {
    const { runtime, delegate, wrappedStore, spawning, hook } = pendingSpawn();
    const timers = vi.spyOn(globalThis, "setTimeout");
    const kill = observeWorkerTermination();
    const started = createDeferred<void>();
    const publishRecord = createDeferred<void>();
    const finished = createDeferred<{ status: "cancelled" }>();
    vi.spyOn(delegate, "startTurn").mockImplementation((input) => {
      started.resolve();
      return makeTurn(input, {
        promptStarted: publishRecord.promise.then(() =>
          wrappedStore.save({
            acpxRecordId: sessionKey,
            lastRequestId: input.requestId,
            pid: worker.pid,
            agentStartedAt: worker.startedAt,
          }),
        ),
        result: finished.promise,
      });
    });
    const controller = new AbortController();
    if (phase === "pre-aborted") {
      controller.abort();
    }
    const handle = {
      sessionKey,
      backend: "acpx",
      runtimeSessionName: sessionKey,
      bridgeSession: { native: true, sessionKey },
    };
    const turn = runtime.startTurn({
      handle,
      requestId: "cold",
      mode: "prompt",
      text: "hi",
      signal: controller.signal,
    });
    try {
      await started.promise;
      controller.abort();
      publishRecord.resolve();
      await turn.promptStarted;
      const deadline = timers.mock.calls.find(([, ms]) => ms === 10_000)?.[0];
      assert(typeof deadline === "function", "Missing teardown deadline");
      deadline();
      expect(kill).toHaveBeenCalledExactlyOnceWith(worker.pid, { force: true, detached: false });
    } finally {
      hook.resolve();
      finished.resolve({ status: "cancelled" });
      await Promise.all([spawning, turn.result]);
    }
  },
);
