import { PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { ReleaseForm } from "../form";

export const metadata = { title: "New update" };

export default async function NewUpdate() {
  await requireStaff();
  return (
    <>
      <PageHeader title="New update" sub="Published updates show as a banner in the app and on the What's new page." />
      <ReleaseForm />
    </>
  );
}
