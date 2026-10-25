import { ButtonLink, Logo } from "@/components/ui";
import { getSession } from "@/lib/auth";

const points = [
  ["Pay to mobile money or bank", "Airtel Money, MTN MoMo, Zamtel Money or any bank, in one go."],
  ["Casual workers, done right", "Tick a daily register. Pay by the day, the week or the piece."],
  ["PAYE, NAPSA and NHIMA worked out", "Plus SDL. Returns ready before the 10th."],
  ["Payslips by WhatsApp, SMS or email", "Every worker gets a payslip they can open on their phone."],
];

export default async function Home() {
  const s = await getSession();
  return (
    <main className="flex min-h-screen flex-col bg-white">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5">
        <Logo className="h-9" />
        {s ? (
          <ButtonLink href="/app">Open OnePayroll</ButtonLink>
        ) : (
          <ButtonLink href="/login" variant="ghost">
            Log in
          </ButtonLink>
        )}
      </header>
      <section className="bg-brand">
        <div className="mx-auto max-w-5xl px-4 py-14 sm:py-20">
          <p className="mb-3 inline-block rounded-full bg-sun px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-forest">
            Launching January 2027
          </p>
          <h1 className="max-w-2xl text-4xl font-extrabold leading-tight tracking-tight text-forest sm:text-5xl">
            Payroll for small businesses. Low cost. Powerful. Simple.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-forest/80">
            Run payroll straight from your phone, and pay your staff and casual workers in one tap.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href={s ? "/app" : "/signup"} variant="dark" className="px-6">
              {s ? "Go to my payroll" : "Start for free"}
            </ButtonLink>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-5xl gap-4 px-4 py-12 sm:grid-cols-2">
        {points.map(([t, d]) => (
          <div key={t} className="rounded-2xl bg-mist p-5">
            <h2 className="font-extrabold">{t}</h2>
            <p className="mt-1 text-sm text-muted">{d}</p>
          </div>
        ))}
      </section>
      <footer className="mt-auto border-t border-line py-6 text-center text-xs text-muted">
        OnePayroll Solutions · Designed and hosted by One Digital · Made for Zambia
      </footer>
    </main>
  );
}
