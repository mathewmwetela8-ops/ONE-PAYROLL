import { PLANS, TRIAL_DAYS } from "@/lib/plans";
import { Legal, SUPPORT } from "../site";

export const metadata = { title: "Terms" };

export default function Terms() {
  return (
    <Legal title="Terms of service" updated="26 October 2026">
      <p>
        These terms are between One Digital and the business that signs up for OnePayroll Solutions (&quot;you&quot;). By creating an account
        or using the service, you agree to them.
      </p>
      <h2>The service</h2>
      <p>
        OnePayroll works out pay, PAYE, NAPSA, NHIMA and SDL from the information you enter, and produces payslips, payment lists, reports and
        returns. It can send payslips by WhatsApp, SMS and email, and prepare payments to mobile money and bank accounts.
      </p>
      <h2>Your responsibilities</h2>
      <ul>
        <li>Enter accurate worker and pay information, and check each pay run before you approve it.</li>
        <li>File returns and pay ZRA, NAPSA and NHIMA on time. OnePayroll prepares the figures; filing and paying remain your duty.</li>
        <li>Have a lawful reason to hold your workers&apos; data, and tell them you use OnePayroll for payroll.</li>
        <li>Keep logins and approval PINs private, and remove people who should no longer have access.</li>
      </ul>
      <h2>Plans and payment</h2>
      <p>
        New accounts get a {TRIAL_DAYS}-day free trial. After that, a paid plan is billed monthly in advance in kwacha. The current plans start at
        K{PLANS.starter.price} a month. If a payment is more than 14 days late we may pause the account; your data is kept and nothing is
        deleted, and the account opens again once it is paid. We give at least 30 days&apos; notice of price changes.
      </p>
      <h2>Changes to the service</h2>
      <p>
        We improve OnePayroll regularly and tell you about notable changes in the app. We update tax and contribution rules when the law changes.
        Planned maintenance is announced in advance where we can.
      </p>
      <h2>Your data</h2>
      <p>
        Your payroll data belongs to you. You can download your reports at any time. Our <a className="font-bold underline" href="/privacy">privacy notice</a>{" "}
        explains how we look after it.
      </p>
      <h2>Liability</h2>
      <p>
        We take care to keep calculations correct and the service available, but we cannot accept liability for losses caused by wrong
        information entered into the service, or for penalties from late filing or payment. Our total liability in any year is limited to the
        fees you paid us in that year. Nothing here limits rights you have under Zambian consumer law.
      </p>
      <h2>Ending the agreement</h2>
      <p>
        You can stop at the end of any month. We may end or pause an account that breaks these terms or is used unlawfully. After an account
        closes, we keep records only as long as the law requires.
      </p>
      <h2>Law</h2>
      <p>These terms are governed by the laws of Zambia.</p>
      <h2>Contact</h2>
      <p>
        <a className="font-bold underline" href={`mailto:${SUPPORT.email}`}>{SUPPORT.email}</a>
      </p>
    </Legal>
  );
}
