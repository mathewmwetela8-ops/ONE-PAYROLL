# OnePayroll

Low-cost, powerful, simple payroll for Zambian small businesses. Designed and hosted by One Digital.

## What it does

- **Businesses sign up** and each business's data is kept separate.
- **Workers**: permanent, contract and casual. Pay by mobile money (Airtel Money, MTN MoMo, Zamtel Money; the network is picked from the number), bank or cash.
- **Daily register** for casual workers: tick who worked, half days, piece-rate units (crates, bags, tasks), overtime. Quick-add a casual with name, phone and NRC.
- **Pay runs**:
  - Monthly payroll for staff, with joiners and leavers pro-rated.
  - Casual pay-outs for any range of days. A register day is never paid twice.
  - Recurring allowances, loans that stop when repaid, and one-off overtime, bonus or advance.
  - Approval with a PIN, after which the run is locked.
- **Statutory**: PAYE bands, NAPSA with its monthly ceiling, NHIMA, Skills Development Levy and Workers' Compensation.
  - Casual and weekly pay is taxed on month-to-date earnings, so several small payments come to the same PAYE and NAPSA as one monthly payment.
- **Payslips**: a private link per worker, opened on a phone or saved as PDF, and sent by WhatsApp, SMS or email.
- **Payouts**: bulk payment files per mobile money network and for the bank, plus a payroll register for Excel.
- **Returns**: what is due by the 10th, and the PAYE, NAPSA and NHIMA schedules.
- **Audit log** of every change.

## Where the rules live

`src/engine` is a pure TypeScript module with no database or framework code.

- Money is held in whole ngwee.
- Statutory rates are dated data in `src/engine/rules.ts`. A budget change is a new entry there, not new code.
- The 2026 rates are pending sign-off by a Zambian payroll accountant.

## Running it

Needs Node 20.9+ and PostgreSQL.

```bash
npm install
cp .env.example .env.local      # set DATABASE_URL
npm run db:migrate
npm run dev                     # http://localhost:3000
```

Tests (the database tests need `TEST_DATABASE_URL`; that database is wiped on every run):

```bash
npm test
```

After changing `src/db/schema.ts`, run `npm run db:generate` to create a migration.

## Not yet connected

These are waiting on outside partners:

- **Live mobile money payouts**: waiting on an aggregator. Bulk files work today.
- **Automatic WhatsApp and SMS sending**: waiting on a messaging provider. Tap-to-send links work today.
- **Portal upload formats** for ZRA, NAPSA and NHIMA.
- **Subscription billing.**

## Test drive

`demo/` builds a browser-only version of the app with sample data and the same payroll engine, as one HTML file: `node demo/build.mjs` writes `demo/dist/onepayroll-test-drive.html`. Data stays in the browser.
