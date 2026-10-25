// Shared with the test drive, so it uses plain markup rather than the app's form components.

type Setup = Record<"email" | "sms" | "whatsapp", { ready: boolean; provider: string | null }>;

function Toggle({ name, label, hint, on, ready }: { name: string; label: string; hint: string; on: boolean; ready: boolean }) {
  return (
    <label className="flex items-start gap-3 rounded-2xl bg-white/60 p-3 ring-1 ring-white">
      <input type="checkbox" name={name} defaultChecked={on} className="mt-0.5 h-5 w-5 accent-[#2fcb74]" />
      <span className="min-w-0 text-sm">
        <span className="font-bold">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
        {!ready && <span className="mt-1 inline-block rounded-full bg-sun/40 px-2 py-0.5 text-[11px] font-bold">Not connected yet</span>}
      </span>
    </label>
  );
}

/** The automatic sending switches, used on the Settings page. */
export function AutomationFields({
  b,
  setup,
}: {
  b: {
    autoPayslipEmail: boolean;
    autoPayslipSms: boolean;
    autoPayslipWhatsapp: boolean;
    reportsEmail: string | null;
    autoReportsEmail: boolean;
  };
  setup: Setup;
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">When you approve a pay run, OnePayroll can send everything out for you.</p>
      <Toggle
        name="autoPayslipWhatsapp"
        label="WhatsApp each worker their payslip"
        hint="A message with their net pay and a link to the payslip."
        on={b.autoPayslipWhatsapp}
        ready={setup.whatsapp.ready}
      />
      <Toggle
        name="autoPayslipSms"
        label="SMS each worker their payslip"
        hint="Works on any phone, no data needed to read the message."
        on={b.autoPayslipSms}
        ready={setup.sms.ready}
      />
      <Toggle
        name="autoPayslipEmail"
        label="Email each worker their payslip"
        hint="With the payslip PDF attached, for workers with an email address."
        on={b.autoPayslipEmail}
        ready={setup.email.ready}
      />
      <Toggle
        name="autoReportsEmail"
        label="Email the reports to my accountant"
        hint="Payroll register, payment list and all payslips as PDFs."
        on={b.autoReportsEmail}
        ready={setup.email.ready}
      />
      <label className="block">
        <span className="mb-1 block text-sm font-semibold">Accountant or reports email</span>
        <input
          name="reportsEmail"
          type="email"
          defaultValue={b.reportsEmail ?? ""}
          placeholder="accounts@example.co.zm"
          className="block min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
        />
      </label>
    </div>
  );
}
