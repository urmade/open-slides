const DEFAULT_WAITFOR_TIMEOUT_MS = 10_000;

export async function waitForFonts(): Promise<void> {
  if (!("fonts" in document)) {
    return;
  }
  await document.fonts.ready;
}

export async function waitForDataWaitfor(
  root: HTMLElement,
  timeoutMs = DEFAULT_WAITFOR_TIMEOUT_MS,
): Promise<void> {
  const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-waitfor]"));
  if (targets.length === 0) {
    return;
  }
  const deadline = performance.now() + timeoutMs;
  await Promise.all(
    targets.map(async (element) => {
      const selector = element.getAttribute("data-waitfor");
      if (!selector) {
        return;
      }
      while (performance.now() < deadline) {
        try {
          if (element.querySelector(selector)) {
            return;
          }
        } catch {
          return;
        }
        await nextPaint();
      }
    }),
  );
}

export function isFrameAnimationSettled(frame: Element): boolean {
  if (typeof document.getAnimations !== "function") {
    return true;
  }
  for (const animation of document.getAnimations()) {
    const effect = animation.effect as KeyframeEffect | null;
    const target = effect?.target;
    if (!effect || !target || !frame.contains(target)) {
      continue;
    }
    if (effect.getComputedTiming().iterations === Infinity) {
      continue;
    }
    if (animation.playState !== "finished") {
      return false;
    }
  }
  return true;
}

export async function waitUntilExportReady(
  root: HTMLElement,
  frames: HTMLElement[],
  options: {
    timeoutMs?: number;
    onSettled?: (settled: number) => void;
  } = {},
): Promise<void> {
  await nextPaint();
  await waitForFonts();
  const timeoutMs = options.timeoutMs ?? 15_000;
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const settled = frames.reduce(
      (count, frame) => count + (isFrameAnimationSettled(frame) ? 1 : 0),
      0,
    );
    options.onSettled?.(settled);
    if (settled === frames.length) {
      break;
    }
    await sleep(100);
  }
  await waitForDataWaitfor(root);
}

export function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) {
        return;
      }
      done = true;
      resolve();
    };
    requestAnimationFrame(finish);
    setTimeout(finish, 50);
  });
}

export function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
