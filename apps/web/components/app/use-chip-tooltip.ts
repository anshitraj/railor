"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";

export type ChipTooltipPosition = { left: number; top: number; flip: boolean };

/**
 * The small "i" chips on a provider card (FEMA, BPS, offers). They sit inside the card's own button,
 * so a tap on one must explain the chip and go no further: stopping pointerdown alone still lets the
 * click select the card, which scrolls a phone down to the detail panel and closes the tooltip at once.
 * A mouse opens on hover; a finger opens and closes by tapping, and a tap anywhere else closes it.
 * `width` and `height` are the tooltip's size; it opens above the chip when there is no room below.
 */
export function useChipTooltip({ width, height, minTop }: { width: number; height: number; minTop: number }) {
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const byTouch = useRef(false);
  const [coords, setCoords] = useState<ChipTooltipPosition | null>(null);

  const open = () => {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect || typeof window === "undefined") return;
    const maxW = Math.min(width, window.innerWidth - 24);
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - maxW - 12);
    const flip = rect.bottom + height > window.innerHeight && rect.top > minTop;
    setCoords({ left, top: flip ? rect.top - 8 : rect.bottom + 8, flip });
  };
  const close = () => setCoords(null);

  useEffect(() => {
    if (!coords) return;
    const outside = (event: globalThis.PointerEvent) => {
      const target = event.target as Element;
      // The tooltip lives in <body>; a tap on it is handled by the chip's own click.
      if (!anchorRef.current?.contains(target) && !target.closest?.('[role="tooltip"]')) close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("pointerdown", outside, true);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [coords]);

  return {
    coords,
    open,
    close,
    chipProps: {
      ref: anchorRef,
      onPointerEnter: (event: PointerEvent) => { if (event.pointerType === "mouse") open(); },
      onPointerLeave: (event: PointerEvent) => { if (event.pointerType === "mouse") close(); },
      onPointerDown: (event: PointerEvent) => {
        byTouch.current = event.pointerType !== "mouse";
        event.stopPropagation();
      },
      onClick: (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        if (byTouch.current && coords) close();
        else open();
      },
    },
  };
}
