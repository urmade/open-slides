import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";

import { SLIDE_HEIGHT, SLIDE_WIDTH } from "@/features/deck-editor/rendering";

import type { TrustedSlideModule } from "./types";

export type MountedSlideModule = {
  container: HTMLElement;
  frames: HTMLElement[];
  dispose: () => void;
};

export function mountSlideModule(
  slide: TrustedSlideModule,
  options: {
    containerId?: string;
    containerClassName?: string;
    frameClassName?: string;
    innerClassName?: string;
  } = {},
): MountedSlideModule {
  const container = document.createElement("div");
  if (options.containerId) {
    container.id = options.containerId;
  }
  if (options.containerClassName) {
    container.className = options.containerClassName;
  }
  container.setAttribute("aria-hidden", "true");
  Object.assign(container.style, {
    position: "fixed",
    left: "-99999px",
    top: "0",
    pointerEvents: "none",
  });
  document.body.appendChild(container);

  const roots: Root[] = [];
  const frames: HTMLElement[] = [];
  for (const Page of slide.pages) {
    const frame = document.createElement("div");
    frame.className = options.frameClassName ?? "";
    frame.setAttribute("data-slide-export-frame", "");
    Object.assign(frame.style, {
      position: "relative",
      width: `${SLIDE_WIDTH}px`,
      height: `${SLIDE_HEIGHT}px`,
      overflow: "hidden",
      background: "#fff",
    });
    const host = options.innerClassName ? document.createElement("div") : frame;
    if (options.innerClassName) {
      host.className = options.innerClassName;
      Object.assign(host.style, {
        width: `${SLIDE_WIDTH}px`,
        height: `${SLIDE_HEIGHT}px`,
      });
      frame.appendChild(host);
    }
    container.appendChild(frame);
    frames.push(frame);
    const root = createRoot(host);
    flushSync(() => root.render(createElement(Page)));
    roots.push(root);
  }

  return {
    container,
    frames,
    dispose: () => {
      for (const root of roots) {
        root.unmount();
      }
      container.remove();
    },
  };
}
