"use client";

import Image from "next/image";
import Link from "next/link";
import { useOptimistic, useRef, useState, useTransition, type ChangeEvent } from "react";
import { moveItem } from "@/lib/move-item";
import { prepareUpload } from "@/lib/prepare-upload";
import type { Photo } from "@/lib/storage/types";
import { ACCEPTED_IMAGE_TYPES } from "@/lib/upload-limits";
import { deletePhoto, logout, reorderPhoto, uploadPhoto, type ActionResult } from "./actions";

const buttonBase =
  "inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 disabled:cursor-not-allowed disabled:opacity-40";
const buttonClass = `${buttonBase} border border-neutral-300 bg-white enabled:hover:border-neutral-400 enabled:hover:bg-neutral-100 enabled:active:bg-neutral-200`;
// Links can't be disabled, so they take the hover styles unconditionally.
const linkButtonClass = `${buttonBase} border border-neutral-300 bg-white hover:border-neutral-400 hover:bg-neutral-100 active:bg-neutral-200`;
const dangerButtonClass = `${buttonBase} border border-neutral-300 bg-white text-red-700 enabled:hover:border-red-300 enabled:hover:bg-red-50 enabled:active:bg-red-100`;
const primaryButtonClass = `${buttonBase} h-12 w-full bg-neutral-900 text-base text-white enabled:hover:bg-neutral-700 enabled:active:bg-neutral-600 sm:w-auto sm:px-6`;

const CONNECTION_ERROR = "Something went wrong. Check your connection and try again.";

type Move = { id: string; direction: "up" | "down" };

type PhotoManagerProps = {
  photos: Photo[];
  /** False when the site is deployed without anywhere to keep uploads. */
  storageReady: boolean;
};

export function PhotoManager({ photos, storageReady }: PhotoManagerProps) {
  // What is in flight right now (shown to the user), or null when idle.
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  // Moves show on screen straight away and save in the background, so several
  // taps in a row don't each have to wait for the server.
  const [shownPhotos, showMove] = useOptimistic(photos, (current, move: Move) =>
    moveItem(current, move.id, move.direction),
  );
  const [savingOrder, startMove] = useTransition();

  function move(id: string, direction: Move["direction"]) {
    setErrors([]);
    startMove(async () => {
      showMove({ id, direction });
      try {
        const result = await reorderPhoto(id, direction);
        if (!result.ok) setErrors([result.error]);
      } catch {
        setErrors([CONNECTION_ERROR]);
      }
    });
  }

  async function run(label: string, task: () => Promise<ActionResult>) {
    setBusy(label);
    setErrors([]);
    try {
      const result = await task();
      if (!result.ok) setErrors([result.error]);
    } catch {
      setErrors([CONNECTION_ERROR]);
    } finally {
      setBusy(null);
    }
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    setErrors([]);
    const failed: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        setBusy(`Uploading ${index + 1} of ${files.length}…`);
        try {
          const body = new FormData();
          body.set("file", await prepareUpload(file), file.name);
          const result = await uploadPhoto(body);
          if (!result.ok) failed.push(`${file.name}: ${result.error}`);
        } catch {
          failed.push(`${file.name}: the upload failed. Check your connection and try again.`);
        }
      }
    } finally {
      setBusy(null);
      setErrors(failed);
    }
  }

  // Uploading or removing locks everything; reordering only locks those two.
  const locked = busy !== null;
  const status = busy ?? (savingOrder ? "Saving order…" : null);

  return (
    <main>
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-medium">Photos</h1>
        <div className="flex items-center gap-2">
          <Link href="/" className={linkButtonClass}>
            View site
          </Link>
          <form action={logout}>
            <button type="submit" className={buttonClass}>
              Sign out
            </button>
          </form>
        </div>
      </header>

      {storageReady ? null : (
        <p role="status" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Photo storage isn&apos;t connected yet, so photos can&apos;t be added. In Vercel, open this
          project&apos;s Storage tab, create a Blob store with public access, connect it, then
          redeploy.
        </p>
      )}

      <div className="mt-6">
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          multiple
          hidden
          onChange={handleFiles}
        />
        <button
          type="button"
          disabled={locked || savingOrder || !storageReady}
          onClick={() => fileInput.current?.click()}
          className={primaryButtonClass}
        >
          Add photos
        </button>
        <p aria-live="polite" className="mt-2 min-h-5 text-sm text-neutral-500">
          {status}
        </p>
        {errors.length > 0 ? (
          <ul role="alert" className="mt-1 space-y-1 text-sm text-red-700">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {shownPhotos.length === 0 ? (
        <p className="mt-10 text-neutral-500">
          No photos yet. Add some and they&apos;ll appear on the site straight away.
        </p>
      ) : (
        <ol className="mt-6 space-y-3">
          {shownPhotos.map((photo, index) => (
            <li
              key={photo.id}
              className="flex gap-3 rounded-xl border border-neutral-200 p-3 sm:gap-4"
            >
              <Image
                src={photo.url}
                alt={`Photo ${index + 1}`}
                width={photo.width}
                height={photo.height}
                sizes="96px"
                className="size-24 shrink-0 rounded-lg object-cover"
              />
              <div className="flex min-w-0 flex-1 items-center">
                <div className="flex w-full gap-2">
                  <button
                    type="button"
                    aria-label="Move earlier"
                    disabled={locked || index === 0}
                    onClick={() => move(photo.id, "up")}
                    className={buttonClass}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label="Move later"
                    disabled={locked || index === shownPhotos.length - 1}
                    onClick={() => move(photo.id, "down")}
                    className={buttonClass}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    disabled={locked || savingOrder}
                    onClick={() => {
                      if (window.confirm("Remove this photo from the site?")) {
                        void run("Removing…", () => deletePhoto(photo.id));
                      }
                    }}
                    className={`${dangerButtonClass} ml-auto`}
                  >
                    Remove
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
