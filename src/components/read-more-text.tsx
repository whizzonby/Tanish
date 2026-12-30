"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Shows the first few lines of a long text with a "Read more" toggle.
 * The toggle only appears when the text actually overflows the clamp.
 */
export function ReadMoreText({ text, className = "" }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      if (!expanded) setOverflows(el.scrollHeight > el.clientHeight + 1);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, expanded]);

  return (
    <div>
      <p
        ref={ref}
        className={`whitespace-pre-line ${expanded ? "" : "line-clamp-5"} ${className}`}
      >
        {text}
      </p>
      {(overflows || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-2 text-sm font-semibold text-gold-600 hover:text-gold-500"
        >
          {expanded ? "Read less" : "Read more"}
        </button>
      )}
    </div>
  );
}
