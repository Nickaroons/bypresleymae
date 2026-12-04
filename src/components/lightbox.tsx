"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { site } from "@/lib/site";
import type { GalleryPhoto } from "./gallery-grid";

const SWIPE_DISTANCE = 50;

const controlClass =
  "absolute z-10 inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white transition-colors duration-200 hover:bg-white/20 active:bg-white/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

type LightboxProps = {
  photos: GalleryPhoto[];
  /** Which photo is showing, or null when the viewer is closed. */
  index: number | null;
  onIndexChange: (index: number | null) => void;
};

/** How the photo on screen arrived: by opening the viewer, or by stepping from another photo. */
type Motion = { direction: -1 | 0 | 1; leavingId: string | null };
const OPENING: Motion = { direction: 0, leavingId: null };

/**
 * Full-screen photo viewer. Built on the native <dialog>, which provides the
 * focus trap, Escape-to-close and focus return to the photo that was clicked.
 * The animations live in globals.css (`.viewer*`).
 */
export function Lightbox({ photos, index, onIndexChange }: LightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const [motion, setMotion] = useState<Motion>(OPENING);

  const count = photos.length;
  // The list can shrink while the viewer is open (a photo removed in the admin).
  const current = index !== null && index < count ? index : null;
  const isOpen = current !== null;

  // Remember the last photo shown so it stays in place while the viewer fades
  // out. Null until the viewer is first opened, so nothing loads before then.
  const [lastId, setLastId] = useState<string | null>(null);
  const currentId = current !== null ? photos[current].id : null;
  if (currentId !== null && currentId !== lastId) setLastId(currentId);

  // Each time the viewer opens, the photo zooms in rather than sliding. This is
  // reset on open, not on close, so the photo doesn't re-animate while fading out.
  const [wasOpen, setWasOpen] = useState(false);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setMotion(OPENING);
  }

  const photo = photos.find((p) => p.id === (currentId ?? lastId)) ?? null;
  const leaving = isOpen ? (photos.find((p) => p.id === motion.leavingId) ?? null) : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  const close = () => onIndexChange(null);
  const step = (direction: 1 | -1) => {
    if (current === null || count < 2) return;
    setMotion({ direction, leavingId: photos[current].id });
    onIndexChange((current + direction + count) % count);
  };

  // Size each photo from its own proportions so it fills the space left by the
  // padding without overflowing: as tall as fits, unless that is too wide.
  const fit = (p: GalleryPhoto): CSSProperties => ({
    width: `min(100%, calc((100dvh - var(--viewer-pad-y)) * ${p.width / p.height}))`,
    aspectRatio: `${p.width} / ${p.height}`,
  });
  const fitSizes = (p: GalleryPhoto) => `min(100vw, ${Math.ceil((p.width / p.height) * 100)}vh)`;

  // Load the neighbours ahead of time so the arrows feel instant.
  const neighbours =
    current === null || count < 2
      ? []
      : [...new Set([(current + 1) % count, (current - 1 + count) % count])].map((i) => photos[i]);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Photo viewer"
      onClose={close}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") step(-1);
        if (event.key === "ArrowRight") step(1);
      }}
      className="viewer fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-black/95 p-0 backdrop:bg-transparent"
    >
      {photo ? (
        // Clicking the dark area around the photo closes the viewer.
        <div
          onClick={close}
          onTouchStart={(event) => {
            const touch = event.touches[0];
            touchStart.current = { x: touch.clientX, y: touch.clientY };
          }}
          onTouchEnd={(event) => {
            const start = touchStart.current;
            touchStart.current = null;
            if (!start) return;
            const touch = event.changedTouches[0];
            const dx = touch.clientX - start.x;
            const dy = touch.clientY - start.y;
            if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
          }}
          className="relative h-full w-full overflow-hidden px-2 py-[calc(var(--viewer-pad-y)/2)] [--viewer-pad-y:8rem] sm:px-20 sm:[--viewer-pad-y:5rem]"
        >
          <button type="button" aria-label="Close" onClick={close} className={`${controlClass} top-3 right-3`}>
            <Icon>
              <path d="M6 6l12 12M18 6L6 18" />
            </Icon>
          </button>

          {/* One grid cell holds both the arriving and the departing photo. */}
          <div
            className="grid h-full w-full place-items-center"
            style={{ "--viewer-direction": motion.direction } as CSSProperties}
          >
            {leaving ? (
              <Image
                key={`leaving-${leaving.id}`}
                src={leaving.url}
                alt=""
                width={leaving.width}
                height={leaving.height}
                sizes={fitSizes(leaving)}
                loading="eager"
                onAnimationEnd={() => setMotion((m) => ({ ...m, leavingId: null }))}
                style={fit(leaving)}
                className="viewer-photo-leave pointer-events-none col-start-1 row-start-1 h-auto"
              />
            ) : null}
            <Image
              key={photo.id}
              src={photo.url}
              alt={`Makeup by ${site.name}`}
              width={photo.width}
              height={photo.height}
              sizes={fitSizes(photo)}
              loading="eager"
              placeholder="blur"
              blurDataURL={photo.blurDataURL}
              onClick={(event) => event.stopPropagation()}
              style={fit(photo)}
              className={`${motion.direction === 0 ? "viewer-photo-open" : "viewer-photo-enter"} col-start-1 row-start-1 h-auto`}
            />
          </div>

          {count > 1 ? (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                onClick={(event) => {
                  event.stopPropagation();
                  step(-1);
                }}
                className={`${controlClass} top-1/2 left-2 -translate-y-1/2 sm:left-4`}
              >
                <Icon>
                  <path d="M15 5l-7 7 7 7" />
                </Icon>
              </button>
              <button
                type="button"
                aria-label="Next photo"
                onClick={(event) => {
                  event.stopPropagation();
                  step(1);
                }}
                className={`${controlClass} top-1/2 right-2 -translate-y-1/2 sm:right-4`}
              >
                <Icon>
                  <path d="M9 5l7 7-7 7" />
                </Icon>
              </button>
              {current !== null ? (
                <p
                  aria-live="polite"
                  className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm text-white/70 tabular-nums"
                >
                  {current + 1} / {count}
                </p>
              ) : null}
            </>
          ) : null}

          <div hidden>
            {neighbours.map((neighbour) => (
              <Image
                key={neighbour.id}
                src={neighbour.url}
                alt=""
                width={neighbour.width}
                height={neighbour.height}
                sizes={fitSizes(neighbour)}
                loading="eager"
              />
            ))}
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-6"
    >
      {children}
    </svg>
  );
}
