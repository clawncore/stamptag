"use client";

import { useState } from "react";

export function ProductThumb({ src, title }: { src?: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className="product-thumb product-thumb-empty" aria-hidden="true" title={title}>
        <svg viewBox="0 0 24 24" width="16" height="16" focusable="false">
          <rect x="3.5" y="5.5" width="17" height="13" rx="2" fill="none" stroke="#9ca3af" strokeWidth="1.6" />
          <circle cx="9" cy="10" r="1.4" fill="#9ca3af" />
          <path d="M5 16.5 9.2 12l3 2.6 2.3-2.2L19 16.5" fill="none" stroke="#9ca3af" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  return (
    // Product images come from Shopify or the local sample catalog.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="product-thumb"
      src={src}
      alt=""
      width={36}
      height={36}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
