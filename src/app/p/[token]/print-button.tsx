"use client";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="no-print rounded-xl bg-forest px-4 py-2.5 text-sm font-bold text-white">
      Save as PDF or print
    </button>
  );
}
