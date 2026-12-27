"use client";

import { useState } from "react";

const SHOTS = [
  { src: "/listing/print.jpg", alt: "StampTag print labels screen with products, quantities, and a label preview" },
  { src: "/listing/barcodes.jpg", alt: "StampTag barcodes screen for generating missing barcodes" },
  { src: "/listing/plans.jpg", alt: "StampTag Free, Pro, and Plus plans" },
];

export function ListingGallery() {
  const [active, setActive] = useState(0);
  const shot = SHOTS[active] ?? SHOTS[0];

  return (
    <div className="listing-gallery">
      <img className="listing-gallery-main" src={shot.src} alt={shot.alt} width={1440} height={900} />
      <div className="listing-gallery-thumbs">
        {SHOTS.map((item, index) => (
          <button
            key={item.src}
            type="button"
            className={index === active ? "is-active" : undefined}
            aria-label={item.alt}
            aria-pressed={index === active}
            onClick={() => setActive(index)}
          >
            <img src={item.src} alt="" width={160} height={100} />
          </button>
        ))}
      </div>
    </div>
  );
}
