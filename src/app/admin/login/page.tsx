import type { Metadata } from "next";
import { site } from "@/lib/site";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="mx-auto mt-[12vh] w-full max-w-sm">
      <h1 className="text-xl font-medium">{site.name} admin</h1>
      <p className="mt-1 text-sm text-neutral-500">Sign in to manage the photos on the site.</p>
      <LoginForm />
    </main>
  );
}
