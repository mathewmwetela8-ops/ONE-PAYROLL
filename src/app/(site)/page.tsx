import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui";
import { HeroIllustration, PayIllustration, RegisterIllustration, ReturnsIllustration } from "@/components/illus";
import { getSession } from "@/lib/auth";
import { getPlatformSettings } from "@/lib/platform";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";
import { SiteFooter, SiteHeader, SUPPORT } from "./site";

export const metadata: Metadata = {
  title: { absolute: "OnePayroll: simple payroll for Zambian businesses" },
  description:
    "Run payroll from your phone. PAYE, NAPSA and NHIMA worked out, casual workers paid by the day, wages sent to Airtel, MTN, Zamtel or bank, and payslips by WhatsApp.",
};

const features = [
  { t: "Pay to mobile money or bank", d: "Airtel Money, MTN MoMo, Zamtel Money or any bank, all from one pay run.", art: PayIllustration },
  { t: "Casual workers, done right", d: "Tick a daily register. Pay by the day, the week or the piece, even the same day.", art: RegisterIllustration },
  { t: "PAYE, NAPSA and NHIMA worked out", d: "Plus SDL. Your ZRA, NAPSA and NHIMA returns are ready well before the 10th.", art: ReturnsIllustration },
];
const more = [
  ["Payslips on their phones", "Every worker gets a payslip by WhatsApp, SMS or email that opens on any phone."],
  ["Approve with a PIN", "Nothing is paid until an owner approves the pay run with their own PIN."],
  ["Your whole team", "Add a payroll officer or a view-only accountant, each with their own login."],
  ["A report for the boss", "One management pack each month: cost by department, what is due, and every return."],
  ["Bring your staff list", "Import from Excel in one go. Departments, bank and mobile money details included."],
  ["Safe and private", "Encrypted connections, locked logins after wrong passwords, and your data kept for you alone."],
];
const steps = [
  ["Add your workers", "Type them in or import your Excel sheet."],
  ["Run payroll", "Check the figures, add overtime or advances, approve with your PIN."],
  ["Pay and send", "Pay wallets and banks, payslips go out, returns are ready."],
];
const faq = [
  ["Do I need a computer?", "No. OnePayroll works on any smartphone browser, and on a computer too if you prefer."],
  ["Is the tax up to date?", "Yes. PAYE bands, NAPSA (with its ceiling), NHIMA and SDL follow the current Zambian rules, and we update them when they change."],
  ["Can I pay casual workers daily?", "Yes. Mark the daily register and pay by the day, the week or per piece, with PAYE worked out correctly for short periods."],
  ["What happens after the free trial?", `You get ${TRIAL_DAYS} days with everything. Afterwards choose a plan, or your data stays safe until you do.`],
  ["Who can see our payroll?", "Only the people you add to your business. One Digital support only looks when you ask for help."],
  ["How do we pay for OnePayroll?", "Monthly by mobile money or bank transfer. Talk to us for yearly billing or several companies."],
];

export default async function Home() {
  const [s, settings] = await Promise.all([getSession(), getPlatformSettings()]);
  const cta = s ? { href: "/app", label: "Go to my payroll" } : settings.publicSignup ? { href: "/signup", label: `Try free for ${TRIAL_DAYS} days` } : { href: `mailto:${SUPPORT.email}`, label: "Talk to us" };
  const plans = Object.entries(PLANS).filter(([, p]) => p.public);
  return (
    <main className="flex min-h-screen flex-col bg-white">
      <SiteHeader signedIn={!!s} />
      <section className="bg-brand">
        <div className="mx-auto grid max-w-5xl items-center gap-6 px-4 py-12 sm:py-16 md:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="mb-3 inline-block rounded-full bg-sun px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-forest">
              Made for Zambian businesses
            </p>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-forest [text-wrap:balance] sm:text-5xl">
              Payroll for small businesses. Low cost. Powerful. Simple.
            </h1>
            <p className="mt-4 max-w-xl text-lg text-forest/80">
              Run payroll from your phone, pay staff and casual workers to mobile money or bank in one go, and let OnePayroll work out PAYE, NAPSA and NHIMA.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href={cta.href} variant="dark" className="px-6">
                {cta.label}
              </ButtonLink>
              <ButtonLink href="/#pricing" variant="ghost" className="px-6">
                See prices
              </ButtonLink>
            </div>
            {!s && <p className="mt-3 text-sm text-forest/70">No card needed. Set up in ten minutes.</p>}
          </div>
          <HeroIllustration className="mx-auto h-auto w-full max-w-md" />
        </div>
      </section>

      <section className="mx-auto grid max-w-5xl gap-4 px-4 py-14 md:grid-cols-3">
        {features.map(({ t, d, art: Art }) => (
          <div key={t} className="rounded-3xl bg-mist p-5">
            <Art className="mb-3 h-28 w-auto" />
            <h2 className="text-lg font-extrabold">{t}</h2>
            <p className="mt-1 text-sm text-muted">{d}</p>
          </div>
        ))}
      </section>

      <section className="bg-forest text-white">
        <div className="mx-auto max-w-5xl px-4 py-14">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Payday in three steps</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {steps.map(([t, d], i) => (
              <li key={t} className="rounded-3xl bg-white/10 p-5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-sun font-extrabold text-forest">{i + 1}</span>
                <h3 className="mt-3 font-extrabold">{t}</h3>
                <p className="mt-1 text-sm text-white/75">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto grid max-w-5xl gap-x-8 gap-y-6 px-4 py-14 sm:grid-cols-2 lg:grid-cols-3">
        {more.map(([t, d]) => (
          <div key={t}>
            <h3 className="font-extrabold">{t}</h3>
            <p className="mt-1 text-sm text-muted">{d}</p>
          </div>
        ))}
      </section>

      <section id="pricing" className="scroll-mt-4 bg-mist">
        <div className="mx-auto max-w-5xl px-4 py-14">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Simple prices in kwacha</h2>
          <p className="mt-1 text-muted">Every plan starts with {TRIAL_DAYS} days free. Change or stop any month.</p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {plans.map(([id, p]) => (
              <div key={id} className={`flex flex-col rounded-3xl bg-white p-6 ${id === "business" ? "ring-4 ring-sun" : "ring-1 ring-line"}`}>
                {id === "business" && <span className="mb-2 self-start rounded-full bg-sun px-2.5 py-0.5 text-xs font-extrabold">Most popular</span>}
                <h3 className="text-lg font-extrabold">{p.name}</h3>
                <p className="text-sm text-muted">{p.blurb}</p>
                <p className="mt-4 text-3xl font-extrabold">
                  {p.price === null ? "Let's talk" : `K${p.price.toLocaleString("en-ZM")}`}
                  {p.price !== null && <span className="text-base font-bold text-muted"> / month</span>}
                </p>
                <ul className="mt-4 flex-1 space-y-1 text-sm">
                  <li>{p.maxWorkers === null ? "Any number of workers" : `Up to ${p.maxWorkers} workers`}</li>
                  <li>{p.maxUsers === null ? "Any number of logins" : `${p.maxUsers} login${p.maxUsers === 1 ? "" : "s"}`}</li>
                  <li>Mobile money and bank payouts</li>
                  <li>Payslips by WhatsApp, SMS and email</li>
                  <li>ZRA, NAPSA and NHIMA returns</li>
                  {id === "enterprise" && <li>Several companies, set-up help and priority support</li>}
                </ul>
                <ButtonLink
                  href={p.price === null || !settings.publicSignup ? `mailto:${SUPPORT.email}?subject=OnePayroll%20${p.name}` : "/signup"}
                  variant={id === "business" ? "primary" : "ghost"}
                  className="mt-5"
                >
                  {p.price === null || !settings.publicSignup ? "Contact us" : "Start free trial"}
                </ButtonLink>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto w-full max-w-3xl scroll-mt-4 px-4 py-14">
        <h2 className="text-2xl font-extrabold sm:text-3xl">Questions</h2>
        <div className="mt-4 divide-y divide-line">
          {faq.map(([q, a]) => (
            <details key={q} className="group py-3">
              <summary className="cursor-pointer list-none font-bold">
                <span className="mr-2 inline-block text-brand-dark transition group-open:rotate-45">+</span>
                {q}
              </summary>
              <p className="mt-2 pl-5 text-sm text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="bg-brand">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-10">
          <h2 className="text-2xl font-extrabold text-forest">Make this month&apos;s payday the easy one.</h2>
          <ButtonLink href={cta.href} variant="dark" className="px-6">
            {cta.label}
          </ButtonLink>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
