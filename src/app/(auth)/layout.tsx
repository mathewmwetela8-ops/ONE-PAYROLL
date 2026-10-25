import { Logo } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col bg-mist">
      <div className="h-1.5 bg-sun" />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-8">
        <Logo className="mb-8 h-9 self-start" />
        <div className="rounded-3xl border border-line bg-white p-5 shadow-sm sm:p-7">{children}</div>
        <p className="mt-6 text-center text-xs text-muted">OnePayroll Solutions · Designed and hosted by One Digital</p>
      </div>
    </main>
  );
}
