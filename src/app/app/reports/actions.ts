"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/forms";
import { safe, str } from "@/lib/action";
import { requireWriter } from "@/lib/auth";
import { CHANNELS, isEmail, type Channel } from "@/lib/delivery";
import { emailReports, parseSpec, sendRunPayslips, summaryText } from "@/lib/reports";
import { baseUrl } from "@/lib/share";

const outcomeText = (status: string, to: string) =>
  status === "sent"
    ? `Sent to ${to}.`
    : status === "test"
      ? `Logged for ${to} (test mode, nothing was sent).`
      : status === "not_set_up"
        ? "Email sending is not set up yet, so it is waiting in the outbox. See Settings."
        : `Could not send to ${to}. See the outbox for the reason.`;

/** Email one report. The spec comes in the form as kind plus month or run. */
export async function emailReport(_: ActionState, fd: FormData): Promise<ActionState> {
  return safe(async () => {
    const { business, user } = await requireWriter();
    const spec = parseSpec({ kind: str(fd, "kind"), month: str(fd, "month") || undefined, run: str(fd, "run") || undefined });
    if (!spec) return { error: "Unknown report" };
    const to = str(fd, "to");
    if (!isEmail(to)) return { error: "Enter a valid email address" };
    const r = await emailReports({ business, specs: [spec], to, trigger: "manual", userId: user.id, runId: spec.runId });
    revalidatePath("/app/reports");
    return r.status === "failed" ? { error: outcomeText(r.status, to) } : { ok: outcomeText(r.status, to) };
  });
}

/** Send everyone in a run their payslip on the ticked channels. */
export async function sendPayslips(runId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return safe(async () => {
    const { business, user } = await requireWriter();
    const channels = CHANNELS.filter((c) => fd.get(c) === "on") as Channel[];
    if (!channels.length) return { error: "Tick at least one way to send" };
    const s = await sendRunPayslips({ business, runId, channels, baseUrl: await baseUrl(), trigger: "manual", userId: user.id });
    revalidatePath("/app/reports");
    revalidatePath(`/app/runs/${runId}`);
    return s.failed && !s.sent && !s.test ? { error: summaryText(s) } : { ok: summaryText(s) };
  });
}
