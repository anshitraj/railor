"use client";

import dynamic from "next/dynamic";
import { memo, useEffect, useRef, useState } from "react";

// Keep first-load suspension local so scrolling to a provider never hides the workspace.
const Guides = dynamic(() => import("./related-guides").then(m => m.RelatedGuides), { loading: () => null });

export const DeferredGuides = memo(function DeferredGuides({ from, to }: { from: string; to: string }) {
  const marker = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!marker.current || !("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        setVisible(true);
      }
    }, { rootMargin: "200px" });
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, []);
  return visible ? <Guides from={from} to={to} /> : <div ref={marker} />;
});
