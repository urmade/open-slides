"use client";

import {
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { SLIDE_HEIGHT, SLIDE_WIDTH } from "@/features/deck-editor/rendering";

type SlideCanvasProps = {
  children: ReactNode;
  scale?: number;
  className?: string;
  flat?: boolean;
  canvasProps?: HTMLAttributes<HTMLDivElement>;
};

export function SlideCanvas({
  children,
  scale,
  className = "",
  flat = false,
  canvasProps,
}: SlideCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState<number | null>(scale ?? null);

  useLayoutEffect(() => {
    if (scale !== undefined) {
      setFitScale(scale);
      return;
    }
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      if (width > 0 && height > 0) {
        setFitScale(Math.min(width / SLIDE_WIDTH, height / SLIDE_HEIGHT));
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [scale]);

  const resolvedScale = scale ?? fitScale ?? 1;
  const wrapperStyle = {
    width: SLIDE_WIDTH * resolvedScale,
    height: SLIDE_HEIGHT * resolvedScale,
    visibility: scale === undefined && fitScale === null ? "hidden" : undefined,
  } satisfies CSSProperties;
  const canvasStyle = {
    width: SLIDE_WIDTH,
    height: SLIDE_HEIGHT,
    transform: `scale(${resolvedScale})`,
    transformOrigin: "top left",
  } satisfies CSSProperties;

  return (
    <div ref={containerRef} className={`slide-canvas-container ${className}`}>
      <div className={`slide-canvas-frame ${flat ? "slide-canvas-flat" : ""}`} style={wrapperStyle}>
        <div {...canvasProps} className="slide-canvas-content" style={canvasStyle}>
          {children}
        </div>
      </div>
    </div>
  );
}
