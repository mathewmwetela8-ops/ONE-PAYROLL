import { Legal, SUPPORT } from "../site";

export const metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <Legal title="Privacy notice" updated="26 October 2026">
      <p>
        OnePayroll Solutions is a service of One Digital (&quot;we&quot;). This notice explains what personal data the service holds, why, and
        the choices you have. It follows the Data Protection Act No. 3 of 2021 of Zambia.
      </p>
      <h2>Who is responsible</h2>
      <p>
        A business that uses OnePayroll (&quot;the employer&quot;) decides what worker data goes in and what it is used for. The employer is the
        data controller for its workers&apos; data, and One Digital processes that data on its behalf. For the accounts of the people who log in,
        and for our own billing, One Digital is the controller.
      </p>
      <h2>What we hold</h2>
      <ul>
        <li>Login accounts: name, email, phone, a scrambled (hashed) password, and the devices and times you sign in.</li>
        <li>Business details: name, TPIN, NAPSA and NHIMA numbers, contact details and payroll settings.</li>
        <li>
          Worker records entered by the employer: name, NRC, TPIN, NAPSA and NHIMA numbers, job, department, pay, attendance, deductions, and bank
          or mobile money details.
        </li>
        <li>Messages sent through the service, such as payslips by WhatsApp, SMS or email, and whether they arrived.</li>
      </ul>
      <h2>Why we use it</h2>
      <ul>
        <li>To work out pay, tax and contributions, produce payslips, payment lists and statutory returns, and send them where the employer asks.</li>
        <li>To keep accounts secure, for example by locking a login after repeated wrong passwords.</li>
        <li>To support customers when they ask for help, bill for the service, and tell customers about updates.</li>
      </ul>
      <p>We do not sell personal data and we do not use worker data for advertising.</p>
      <h2>Who else sees it</h2>
      <p>
        Only people the employer adds to its business, and One Digital staff when needed to support or secure the service. We use providers to
        host the service and to deliver messages (email, SMS and WhatsApp providers). They may only use the data to provide that service to us.
        Some providers store or process data outside Zambia; where they do, we use providers that protect it to a standard at least equal to
        Zambian law.
      </p>
      <h2>How we protect it</h2>
      <ul>
        <li>Connections are encrypted, and passwords and approval PINs are stored only as hashes.</li>
        <li>Staff access needs two-step verification and every admin action is logged.</li>
        <li>Each business sees only its own data, and payroll is approved with the owner&apos;s PIN.</li>
        <li>The database is backed up daily.</li>
      </ul>
      <h2>How long we keep it</h2>
      <p>
        While the employer&apos;s account is open, and afterwards for as long as the law requires payroll and tax records to be kept. An employer
        can ask us to delete its data once that period has passed.
      </p>
      <h2>Your rights</h2>
      <p>
        You may ask to see, correct or delete personal data about you, or object to how it is used. Workers should usually ask their employer
        first, since the employer controls payroll records; we will help the employer respond. You can also complain to the Office of the Data
        Protection Commissioner.
      </p>
      <h2>Contact</h2>
      <p>
        Email <a className="font-bold underline" href={`mailto:${SUPPORT.email}`}>{SUPPORT.email}</a> about anything in this notice.
      </p>
    </Legal>
  );
}
