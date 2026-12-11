export type HistoryFrameSource = "saved" | "live" | "unknown" | "mixed";
export type HistoryFramePane = HTMLElement & {
  readonly ownsRouteComposer: boolean;
  readonly presented: boolean;
  readonly sessionKey: string;
};
export type HistoryFrameBubble = {
  preparation: { message: unknown };
  options: { sessionKey?: string };
};
type Probe = {
  record(messages: readonly unknown[], source: "saved" | "live"): void;
  restored(messages: readonly unknown[] | undefined, adopted: readonly unknown[]): void;
  bind(element: Element, bubble: HistoryFrameBubble): void;
  observe(root: HTMLElement, bubbles: ReadonlyMap<string, HTMLElement>): void;
  attach(pane: HistoryFramePane): void;
};
export let firstHistoryFrame: Probe | undefined;
export function installFirstHistoryFrame(probe: Probe): void {
  firstHistoryFrame = probe;
}
