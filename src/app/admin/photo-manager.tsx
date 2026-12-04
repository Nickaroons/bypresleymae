"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type ChangeEvent } from "react";
import { prepareUpload } from "@/lib/prepare-upload";
import type { Photo } from "@/lib/storage/types";
import { ACCEPTED_IMAGE_TYPES } from "@/lib/upload-limits";
import {
  deletePhoto,
  logout,
  reorderPhoto,
  updatePhotoAlt,
  uploadPhoto,
  type ActionResult,
} from "./actions";

const buttonClass =
  "inline-flex h-11 min-w-11 items-center justify-center rounded-lg border border-neutral-300 px-3 text-sm font-medium disabled:opacity-40";

export function PhotoManager({ photos }: { photos: Photo[] }) {
  // What is in flight right now (shown to the user), or null when idle.
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  async function run(label: string, task: () => Promise<ActionResult>) {
    setBusy(label);
    setErrors([]);
    try {
      const result = await task();
      if (!result.ok) setErrors([result.error]);
    } catch {
      setErrors(["Something went wrong. Check your connection and try again."]);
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

  const disabled = busy !== null;

  return (
    <main>
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-medium">Photos</h1>
        <div className="flex items-center gap-2">
          <Link href="/" className={buttonClass}>
            View site
          </Link>
          <form action={logout}>
            <button type="submit" className={buttonClass}>
              Sign out
            </button>
          </form>
        </div>
      </header>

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
          disabled={disabled}
          onClick={() => fileInput.current?.click()}
          className="h-12 w-full rounded-lg bg-neutral-900 text-base font-medium text-white disabled:opacity-60 sm:w-auto sm:px-6"
        >
          Add photos
        </button>
        <p aria-live="polite" className="mt-2 min-h-5 text-sm text-neutral-500">
          {busy}
        </p>
        {errors.length > 0 ? (
          <ul role="alert" className="mt-1 space-y-1 text-sm text-red-700">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {photos.length === 0 ? (
        <p className="mt-10 text-neutral-500">
          No photos yet. Add some and they&apos;ll appear on the site straight away.
        </p>
      ) : (
        <ol className="mt-6 space-y-3">
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              className="flex gap-3 rounded-xl border border-neutral-200 p-3 sm:gap-4"
            >
              <Image
                src={photo.url}
                alt={photo.alt}
                width={photo.width}
                height={photo.height}
                sizes="96px"
                className="size-24 shrink-0 rounded-lg object-cover"
              />
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                <label className="block text-xs text-neutral-500">
                  Description (optional)
                  <input
                    type="text"
                    defaultValue={photo.alt}
                    maxLength={200}
                    placeholder="e.g. Soft glam bridal look"
                    disabled={disabled}
                    onBlur={(event) => {
                      const alt = event.target.value.trim();
                      if (alt !== photo.alt) {
                        void run("Saving…", () => updatePhotoAlt(photo.id, alt));
                      }
                    }}
                    className="mt-1 h-11 w-full rounded-lg border border-neutral-300 px-3 text-base text-neutral-900 outline-none focus:border-neutral-900"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-label="Move earlier"
                    disabled={disabled || index === 0}
                    onClick={() => run("Moving…", () => reorderPhoto(photo.id, "up"))}
                    className={buttonClass}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label="Move later"
                    disabled={disabled || index === photos.length - 1}
                    onClick={() => run("Moving…", () => reorderPhoto(photo.id, "down"))}
                    className={buttonClass}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (window.confirm("Remove this photo from the site?")) {
                        void run("Removing…", () => deletePhoto(photo.id));
                      }
                    }}
                    className={`${buttonClass} ml-auto text-red-700`}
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
