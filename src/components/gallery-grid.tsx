"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { site } from "@/lib/site";
import type { Photo } from "@/lib/storage/types";
import { Lightbox } from "./lightbox";

export type GalleryPhoto = Pick<Photo, "id" | "url" | "width" | "height" | "blurDataURL">;

/** How many images sit above the fold and should load immediately. */
const EAGER_COUNT = 2;

export function GalleryGrid({ photos }: { photos: GalleryPhoto[] }) {
  // Index of the photo open in the viewer, or null when it is closed.
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <>
      <ul className="columns-2 gap-3 sm:gap-4 lg:columns-3">
        {photos.map((photo, index) => (
          <li
            key={photo.id}
            // --i staggers the entrance animation (see `.gallery-item` in globals.css).
            style={{ "--i": index } as CSSProperties}
            className="gallery-item mb-3 break-inside-avoid sm:mb-4"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(index)}
              aria-label={`View photo ${index + 1} of ${photos.length} larger`}
              className="group block w-full cursor-zoom-in overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
            >
              <Image
                src={photo.url}
                alt={`Makeup by ${site.name}`}
                width={photo.width}
                height={photo.height}
                sizes="(min-width: 1024px) 33vw, 50vw"
                placeholder="blur"
                blurDataURL={photo.blurDataURL}
                loading={index < EAGER_COUNT ? "eager" : "lazy"}
                className="h-auto w-full transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
              />
            </button>
          </li>
        ))}
      </ul>

      <Lightbox photos={photos} index={openIndex} onIndexChange={setOpenIndex} />
    </>
  );
}
