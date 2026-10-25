import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import type { ActionState } from "@/components/forms";

/** Run a server action body and turn failures into a message for the form. */
export async function safe(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try {
    return (await fn()) ?? undefined;
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof ZodError) return { error: e.issues[0]?.message ?? "Please check the form" };
    if (e instanceof Error) {
      if ((e as { code?: string }).code === "23505") return { error: "That record already exists (check the NRC or email)." };
      console.error(e);
      return { error: e.message };
    }
    return { error: "Something went wrong" };
  }
}

export function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

export function opt(fd: FormData, key: string): string | null {
  return str(fd, key) || null;
}
