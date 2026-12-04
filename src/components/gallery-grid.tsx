"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { site } from "@/lib/site";
import type { Photo } from "@/lib/storage/types";
import { Lightbox } from "./lightbox";

export type GalleryPhoto = Pick<
  Photo,
  "id" | "url" | "width" | "height" | "blurDataURL"
>;

/** How many images sit above the fold and should load immediately. */
const EAGER_COUNT = 2;

/*
 * Layout: photos are placed in the order they are listed, each into whichever
 * column is currently shortest, so the gallery reads left to right, row by
 * row, while photos keep their own shapes. It is a CSS grid of thin rows (see
 * `.gallery-grid` in globals.css); each photo spans as many rows as its shape
 * needs. `rowsPerColumnWidth` is how many rows make up one column width.
 */
const FINEST_ROWS = 50;
const COARSEST_ROWS = 8;
/** Browsers stop laying out a grid after 10,000 rows (Firefox); stay well under. */
const MAX_GRID_ROWS = 9000;
/** Fewest columns and most gap rows the stylesheet uses, i.e. the tallest layout. */
const FEWEST_COLUMNS = 2;
const MOST_GAP_ROWS = 3;

function rowsPerColumnWidth(photos: GalleryPhoto[]): number {
  const stackedHeights = photos.reduce(
    (sum, photo) => sum + photo.height / photo.width,
    0,
  );
  const budget = MAX_GRID_ROWS * FEWEST_COLUMNS - photos.length * MOST_GAP_ROWS;
  const fits = Math.floor(budget / Math.max(stackedHeights, 1));
  return Math.max(COARSEST_ROWS, Math.min(FINEST_ROWS, fits));
}

export function GalleryGrid({ photos }: { photos: GalleryPhoto[] }) {
  // Index of the photo open in the viewer, or null when it is closed.
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const rows = rowsPerColumnWidth(photos);

  return (
    <>
      <div className="gallery">
        <ul
          className="gallery-grid"
          style={{ "--rows-per-column": rows } as CSSProperties}
        >
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              style={
                {
                  // --i staggers the entrance animation (see `.gallery-item` in globals.css).
                  "--i": index,
                  "--rows": Math.max(
                    1,
                    Math.round((rows * photo.height) / photo.width),
                  ),
                } as CSSProperties
              }
              className="gallery-item"
            >
              <button
                type="button"
                onClick={() => setOpenIndex(index)}
                aria-label={`View photo ${index + 1} of ${photos.length} larger`}
                className="group block size-full cursor-zoom-in overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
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
                  className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
                />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <Lightbox
        photos={photos}
        index={openIndex}
        onIndexChange={setOpenIndex}
      />
    </>
  );
}
