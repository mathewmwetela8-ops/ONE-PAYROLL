import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { releases } from "@/db/schema";
import { PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { ReleaseForm } from "../form";

export const metadata = { title: "Edit update" };

export default async function EditUpdate({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [r] = await db.select().from(releases).where(eq(releases.id, id));
  if (!r) notFound();
  return (
    <>
      <PageHeader title="Edit update" />
      <ReleaseForm release={r} />
    </>
  );
}
