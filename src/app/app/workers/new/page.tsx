import { Card, PageHeader } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { saveWorker } from "../actions";
import { WorkerForm } from "../worker-form";

export const metadata = { title: "Add worker" };

export default async function NewWorkerPage({ searchParams }: { searchParams: Promise<{ type?: string; returnTo?: string }> }) {
  await requireBusiness();
  const { type, returnTo } = await searchParams;
  return (
    <>
      <PageHeader title={type === "casual" ? "Add a casual worker" : "Add a worker"} sub="Name, phone and NRC are enough to get started." />
      <Card>
        <WorkerForm action={saveWorker.bind(null, null)} defaultType={type === "casual" ? "casual" : undefined} returnTo={returnTo} />
      </Card>
    </>
  );
}
