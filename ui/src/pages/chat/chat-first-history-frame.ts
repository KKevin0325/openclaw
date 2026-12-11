import { getSafeSessionStorage } from "../../local-storage.ts";
import type { createFirstHistoryFrameProbe } from "./chat-first-history-frame.runtime.ts";

export let firstHistoryFrame: ReturnType<typeof createFirstHistoryFrameProbe> | undefined;

export async function startFirstHistoryFrameProbe() {
  try {
    if (getSafeSessionStorage()?.getItem("openclaw.inspectFirstHistoryFrame") !== "1") {
      return;
    }
    const missed = new WeakSet<HTMLElement>();
    firstHistoryFrame = {
      record() {},
      bind() {},
      observe(root, bubbles) {
        if (bubbles.size) {
          missed.add(root);
        }
      },
      read: () => undefined,
    };
    const { createFirstHistoryFrameProbe } = await import("./chat-first-history-frame.runtime.ts");
    firstHistoryFrame = createFirstHistoryFrameProbe(missed);
  } catch {
    firstHistoryFrame = undefined;
  }
}
