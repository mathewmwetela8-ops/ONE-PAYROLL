"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, type ActionState } from "@/components/forms";
import { Field, Input, Select } from "@/components/ui";
import type { Worker } from "@/db/schema";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;
const k = (n?: number | null) => (n ? (n / 100).toFixed(2).replace(/\.00$/, "") : "");

export function WorkerForm({
  action,
  worker,
  defaultType,
  returnTo,
  departments = [],
}: {
  action: Action;
  worker?: Worker;
  defaultType?: Worker["type"];
  returnTo?: string;
  /** Departments already in use, offered as suggestions. */
  departments?: string[];
}) {
  const [type, setType] = useState<Worker["type"]>(worker?.type ?? defaultType ?? "permanent");
  const initialMethod = worker ? (["airtel", "mtn", "zamtel"].includes(worker.payMethod) ? "mobile" : worker.payMethod) : "mobile";
  const [method, setMethod] = useState(initialMethod);
  const casual = type === "casual";
  const pieces = Object.values(worker?.pieceRates ?? {});

  return (
    <ActionForm action={action} className="space-y-6">
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      <fieldset className="space-y-4">
        <legend className="mb-2 font-bold">Who</legend>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Worker type">
          {(["permanent", "contract", "casual"] as const).map((t) => (
            <label
              key={t}
              className={`cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm font-bold capitalize ${type === t ? "border-brand bg-brand/15" : "border-line"}`}
            >
              <input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
              {t}
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="First name">
            <Input name="firstName" defaultValue={worker?.firstName} required autoFocus={!worker} />
          </Field>
          <Field label="Last name">
            <Input name="lastName" defaultValue={worker?.lastName} required />
          </Field>
          <Field label="Phone">
            <Input
              name="phone"
              type="tel"
              inputMode="tel"
              placeholder="097 123 4567"
              defaultValue={worker?.phone ? "0" + worker.phone.slice(3) : ""}
            />
          </Field>
          <Field label="NRC" hint="Like 123456/10/1">
            <Input name="nrc" placeholder="123456/10/1" defaultValue={worker?.nrc ?? ""} />
          </Field>
          <Field label="Department" hint="Optional. Groups workers on lists and reports">
            <Input name="department" list="departments" placeholder="Like Shop or Workshop" defaultValue={worker?.department ?? ""} />
            <datalist id="departments">
              {departments.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </Field>
          {!casual && (
            <>
              <Field label="Job title">
                <Input name="jobTitle" defaultValue={worker?.jobTitle ?? ""} />
              </Field>
              <Field label="Email" hint="For emailed payslips">
                <Input name="email" type="email" defaultValue={worker?.email ?? ""} />
              </Field>
            </>
          )}
          <Field label="Start date">
            <Input name="startDate" type="date" defaultValue={worker?.startDate ?? new Date().toISOString().slice(0, 10)} />
          </Field>
          {worker && (
            <Field label="Last day" hint="Leave empty while they still work here">
              <Input name="endDate" type="date" defaultValue={worker.endDate ?? ""} />
            </Field>
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 font-bold">Pay</legend>
        {casual ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Paid">
              <Select name="payFrequency" defaultValue={worker?.payFrequency === "daily" ? "daily" : "weekly"}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </Select>
            </Field>
            <Field label="Daily rate (K)">
              <Input name="dailyRate" inputMode="decimal" defaultValue={k(worker?.dailyRate)} placeholder="150" />
            </Field>
            <Field label="Overtime per hour (K)">
              <Input name="overtimeHourly" inputMode="decimal" defaultValue={k(worker?.overtimeHourly)} />
            </Field>
            <div className="sm:col-span-3">
              <p className="mb-2 text-sm font-semibold">
                Piece rates <span className="font-normal text-muted">(optional: pay per crate, bag, task…)</span>
              </p>
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="grid grid-cols-2 gap-2">
                    <Input
                      name={`pieceLabel${i}`}
                      placeholder={i === 0 ? "crates" : "unit"}
                      defaultValue={pieces[i]?.label ?? ""}
                      aria-label={`Piece unit ${i + 1}`}
                    />
                    <Input
                      name={`pieceRate${i}`}
                      inputMode="decimal"
                      placeholder="K per unit"
                      defaultValue={k(pieces[i]?.rate)}
                      aria-label={`Rate per unit ${i + 1}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Monthly basic pay (K)">
              <Input name="basicMonthly" inputMode="decimal" required defaultValue={k(worker?.basicMonthly)} placeholder="6500" />
            </Field>
            <Field label="Overtime per hour (K)">
              <Input name="overtimeHourly" inputMode="decimal" defaultValue={k(worker?.overtimeHourly)} />
            </Field>
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 font-bold">Paid to</legend>
        <div className="grid grid-cols-3 gap-2">
          {[
            ["mobile", "Mobile money"],
            ["bank", "Bank"],
            ["cash", "Cash"],
          ].map(([v, l]) => (
            <label
              key={v}
              className={`cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm font-bold ${method === v ? "border-brand bg-brand/15" : "border-line"}`}
            >
              <input type="radio" name="payMethod" value={v} checked={method === v} onChange={() => setMethod(v)} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
        {method === "mobile" && (
          <Field
            label="Mobile money number"
            hint="Airtel, MTN or Zamtel. We pick the network from the number. Leave empty to use their phone."
          >
            <Input name="msisdn" type="tel" inputMode="tel" defaultValue={worker?.msisdn ? "0" + worker.msisdn.slice(3) : ""} />
          </Field>
        )}
        {method === "bank" && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Bank">
              <Input name="bankName" defaultValue={worker?.bankName ?? ""} placeholder="Zanaco" />
            </Field>
            <Field label="Branch">
              <Input name="bankBranch" defaultValue={worker?.bankBranch ?? ""} />
            </Field>
            <Field label="Account number">
              <Input name="accountNumber" defaultValue={worker?.accountNumber ?? ""} inputMode="numeric" />
            </Field>
          </div>
        )}
      </fieldset>

      <details className="rounded-xl border border-line p-4" open={!!worker && !casual}>
        <summary className="cursor-pointer font-bold">Tax and statutory numbers</summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Field label="TPIN">
            <Input name="tpin" defaultValue={worker?.tpin ?? ""} inputMode="numeric" />
          </Field>
          <Field label="NAPSA number">
            <Input name="napsaNo" defaultValue={worker?.napsaNo ?? ""} />
          </Field>
          <Field label="NHIMA number">
            <Input name="nhimaNo" defaultValue={worker?.nhimaNo ?? ""} />
          </Field>
        </div>
        <div className="mt-4 space-y-2 text-sm">
          <p className="font-semibold">Exempt from</p>
          {[
            ["exemptPaye", "PAYE", worker?.exemptPaye],
            ["exemptNapsa", "NAPSA (for example, over retirement age)", worker?.exemptNapsa],
            ["exemptNhima", "NHIMA", worker?.exemptNhima],
          ].map(([n, l, v]) => (
            <label key={n as string} className="flex items-center gap-2">
              <input type="checkbox" name={n as string} defaultChecked={!!v} className="h-5 w-5 accent-brand" /> {l}
            </label>
          ))}
        </div>
      </details>

      <SubmitButton className="w-full sm:w-auto">{worker ? "Save changes" : "Add worker"}</SubmitButton>
    </ActionForm>
  );
}
