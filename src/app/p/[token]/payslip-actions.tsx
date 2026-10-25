"use client";

import { buttonClass, Icon, ICONS } from "@/components/ui";

/** Download the payslip as a PDF file, or print this page (the print layout hides the buttons). */
export function PayslipActions({ pdfHref }: { pdfHref: string }) {
  return (
    <div className="no-print grid grid-cols-2 gap-2">
      <a href={`${pdfHref}?download`} className={buttonClass("primary")}>
        <Icon d={ICONS.download} />
        Save PDF
      </a>
      <button onClick={() => window.print()} className={buttonClass("dark")}>
        <Icon d={ICONS.print} />
        Print
      </button>
    </div>
  );
}
