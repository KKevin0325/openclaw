import type { createFirstHistoryFrameProbe } from "./chat-first-history-frame.runtime.ts";

export let firstHistoryFrame: ReturnType<typeof createFirstHistoryFrameProbe> | undefined;

export async function startFirstHistoryFrameProbe() {
  try {
    if (sessionStorage.getItem("openclaw.inspectFirstHistoryFrame") === "1") {
      const { createFirstHistoryFrameProbe } =
        await import("./chat-first-history-frame.runtime.ts");
      firstHistoryFrame = createFirstHistoryFrameProbe();
    }
  } catch {
    firstHistoryFrame = undefined;
  }
}
