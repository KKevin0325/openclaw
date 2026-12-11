import {
  installFirstHistoryFrame,
  type HistoryFrameSource as Source,
  type HistoryFramePane as ChatPaneElement,
  type HistoryFrameBubble as Bubble,
} from "./chat-first-history-frame.ts";

function createFirstHistoryFrameProbe() {
  const sources = new WeakMap<object, Source>();
  const mounted = new WeakMap<Element, Bubble>();
  const scheduled = new WeakSet<HTMLElement>();
  const observations = new WeakMap<ChatPaneElement, { key: string; source: Source }>();
  const selected = (root: HTMLElement) => {
    const pane = root.closest<ChatPaneElement>("openclaw-chat-pane.chat-pane-cache__pane--active");
    return pane?.presented && pane.ownsRouteComposer && !pane.inert && !document.hidden
      ? pane
      : null;
  };
  const sample = (
    root: HTMLElement,
    key: string,
    bubbles: ReadonlyMap<string, HTMLElement>,
  ): Source | undefined => {
    const viewport = root.closest(".chat-thread")?.getBoundingClientRect();
    if (!viewport) {
      return undefined;
    }
    let observed: Source | undefined;
    for (const bubble of bubbles.values()) {
      if (
        !bubble.dataset.entryId ||
        !root.contains(bubble) ||
        bubble.closest("[inert], [aria-hidden=true], [data-prepared-row]") ||
        !bubble.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      ) {
        continue;
      }
      const rect = bubble.getBoundingClientRect();
      const left = Math.max(0, viewport.left, rect.left);
      const right = Math.min(innerWidth, viewport.right, rect.right);
      const top = Math.max(0, viewport.top, rect.top);
      const bottom = Math.min(innerHeight, viewport.bottom, rect.bottom);
      if (
        left >= right ||
        top >= bottom ||
        !bubble.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
      ) {
        continue;
      }
      const view = mounted.get(bubble);
      const message = view?.options.sessionKey === key ? view.preparation.message : undefined;
      const source = message && typeof message === "object" ? sources.get(message) : undefined;
      if (source !== "live" && source !== "saved") {
        return "unknown";
      }
      observed = observed && observed !== source ? "mixed" : source;
    }
    return observed;
  };
  return {
    restored(messages: readonly unknown[] | undefined, adopted: readonly unknown[]) {
      if (messages === adopted) {
        this.record(adopted, "saved");
      }
    },
    record(messages: readonly unknown[], source: "live" | "saved") {
      for (const message of messages) {
        if (message && typeof message === "object") {
          const previous = sources.get(message);
          sources.set(message, previous && previous !== source ? "unknown" : source);
        }
      }
    },
    bind(element: Element, bubble: Bubble) {
      mounted.set(element, bubble);
    },
    observe(root: HTMLElement, bubbles: ReadonlyMap<string, HTMLElement>) {
      const pane = selected(root);
      if (
        root.style.visibility ||
        !pane ||
        !pane.sessionKey ||
        observations.get(pane)?.key === pane.sessionKey ||
        scheduled.has(root)
      ) {
        return;
      }
      const key = pane.sessionKey;
      const exposed = sample(root, key, bubbles);
      scheduled.add(root);
      requestAnimationFrame(() => {
        const current = () =>
          selected(root) === pane && root.isConnected && pane.sessionKey === key;
        const first = current() ? sample(root, key, bubbles) : undefined;
        if (!first && !exposed) {
          scheduled.delete(root);
          return;
        }
        requestAnimationFrame(() => {
          scheduled.delete(root);
          if (!current() || observations.get(pane)?.key === key) {
            return;
          }
          const stable =
            first && (!exposed || exposed === first) && sample(root, key, bubbles) === first;
          observations.set(pane, { key, source: stable ? first : "unknown" });
        });
      });
    },
    attach(pane: ChatPaneElement) {
      Object.defineProperty(pane, "firstHistoryFrame", {
        configurable: true,
        get() {
          const observation = observations.get(pane);
          return observation && selected(pane) === pane && observation.key === pane.sessionKey
            ? observation.source
            : undefined;
        },
      });
    },
  };
}

installFirstHistoryFrame(createFirstHistoryFrameProbe());
