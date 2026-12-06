"use client";

import { useState } from "react";

export function RecipePhoto({
  src,
  alt,
  className = "",
  placeholderClassName = "text-4xl",
}: Readonly<{ src: string | null; alt: string; className?: string; placeholderClassName?: string }>) {
  const [failed, setFailed] = useState<string | null>(null);

  if (!src || failed === src) {
    return (
      <div
        aria-hidden
        className={`flex items-center justify-center bg-linear-to-br from-accent-soft to-hover ${placeholderClassName} ${className}`}
      >
        {/* A plain outline of a covered dish, sized by the font size. */}
        <svg viewBox="0 0 24 24" className="h-[1em] w-[1em] text-muted" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
          <path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 8V6.5M10.5 6.5h3" />
        </svg>
      </div>
    );
  }

  return (
    // Photos stay on the recipe's own site; next/image would need every recipe host allow-listed.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      className={`object-cover ${className}`}
    />
  );
}
