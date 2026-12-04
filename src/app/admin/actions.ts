"use server";

import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  endSession,
  isAuthConfigured,
  requireAdmin,
  startSession,
  verifyPassword,
} from "@/lib/auth";
import { UnsupportedImageError } from "@/lib/image";
import { PHOTOS_TAG, addPhoto, movePhoto, removePhoto, setPhotoAlt } from "@/lib/photos";
import { clearFailures, isLockedOut, recordFailure } from "@/lib/rate-limit";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";

export type LoginState = { error?: string };
export type ActionResult = { ok: true } | { ok: false; error: string };

const fail = (error: string): ActionResult => ({ ok: false, error });

export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  if (!isAuthConfigured()) {
    return {
      error: "Admin login isn't set up yet: ADMIN_PASSWORD and SESSION_SECRET must be set on the server.",
    };
  }

  const forwardedFor = (await headers()).get("x-forwarded-for");
  const client = forwardedFor?.split(",")[0]?.trim() || "unknown";
  if (isLockedOut(client)) {
    return { error: "Too many attempts. Please wait 15 minutes and try again." };
  }

  const password = formData.get("password");
  if (typeof password !== "string" || !verifyPassword(password)) {
    recordFailure(client);
    await new Promise((resolve) => setTimeout(resolve, 400));
    return { error: "Incorrect password." };
  }

  clearFailures(client);
  await startSession();
  redirect("/admin");
}

export async function logout(): Promise<void> {
  await endSession();
  redirect("/admin/login");
}

// Server Actions are public HTTP endpoints, so each one checks the session
// itself and treats its arguments as untrusted.

export async function uploadPhoto(formData: FormData): Promise<ActionResult> {
  await requireAdmin();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("No photo was received.");
  if (file.size > MAX_UPLOAD_BYTES) return fail("That photo is too large.");

  try {
    await addPhoto(Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    if (error instanceof UnsupportedImageError) {
      return fail("That file couldn't be read as a photo. Try a JPEG or PNG.");
    }
    throw error;
  }

  updateTag(PHOTOS_TAG);
  return { ok: true };
}

export async function deletePhoto(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (typeof id !== "string") return fail("Invalid request.");
  await removePhoto(id);
  updateTag(PHOTOS_TAG);
  return { ok: true };
}

export async function reorderPhoto(id: string, direction: "up" | "down"): Promise<ActionResult> {
  await requireAdmin();
  if (typeof id !== "string" || (direction !== "up" && direction !== "down")) {
    return fail("Invalid request.");
  }
  await movePhoto(id, direction);
  updateTag(PHOTOS_TAG);
  return { ok: true };
}

export async function updatePhotoAlt(id: string, alt: string): Promise<ActionResult> {
  await requireAdmin();
  if (typeof id !== "string" || typeof alt !== "string") return fail("Invalid request.");
  await setPhotoAlt(id, alt);
  updateTag(PHOTOS_TAG);
  return { ok: true };
}
