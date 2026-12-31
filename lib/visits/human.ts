/**
 * Holds page views until something only a person does: move, tap, type or turn a wheel. Crawlers that run
 * our scripts load a page and leave without any of these, so they are never counted. Scroll events are
 * left out on purpose, because a script can cause them.
 */
export const HUMAN_SIGNALS = ["pointermove", "pointerdown", "keydown", "touchstart", "wheel"] as const;

/** Enough for one person; a bound so a page that is never touched cannot collect forever. */
const MAX_HELD = 20;

export function createHumanGate<T>(options: {
  target: EventTarget;
  webdriver: boolean;
  send: (view: T) => void;
  /** Overridden in tests: events made by a script are not trusted. */
  isTrusted?: (event: Event) => boolean;
}) {
  const { target, webdriver, send, isTrusted = (event) => event.isTrusted } = options;
  let seen = false;
  let held: T[] = [];

  const stop = () => HUMAN_SIGNALS.forEach((name) => target.removeEventListener(name, onSignal));
  const onSignal = (event: Event) => {
    if (!isTrusted(event)) return;
    seen = true;
    stop();
    const views = held;
    held = [];
    views.forEach(send);
  };
  if (!webdriver) HUMAN_SIGNALS.forEach((name) => target.addEventListener(name, onSignal, { passive: true }));

  return {
    count(view: T): void {
      if (webdriver) return;
      if (seen) send(view);
      else if (held.length < MAX_HELD) held = [...held, view];
    },
  };
}
