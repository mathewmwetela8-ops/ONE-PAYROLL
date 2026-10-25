import { Card, PageHeader } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { departmentsOf } from "@/lib/departments";
import { saveWorker } from "../actions";
import { WorkerForm } from "../worker-form";
import { RegisterIllustration, TeamIllustration } from "@/components/illus";

export const metadata = { title: "Add worker" };

export default async function NewWorkerPage({ searchParams }: { searchParams: Promise<{ type?: string; returnTo?: string }> }) {
  const { business } = await requireBusiness();
  const { type, returnTo } = await searchParams;
  return (
    <>
      <PageHeader
        art={type === "casual" ? <RegisterIllustration className="h-28 w-auto" /> : <TeamIllustration className="h-28 w-auto" />}
        title={type === "casual" ? "Add a casual worker" : "Add a worker"}
        sub="Name, phone and NRC are enough to get started."
      />
      <Card>
        <WorkerForm
          action={saveWorker.bind(null, null)}
          defaultType={type === "casual" ? "casual" : undefined}
          returnTo={returnTo}
          departments={await departmentsOf(business.id)}
        />
      </Card>
    </>
  );
}
