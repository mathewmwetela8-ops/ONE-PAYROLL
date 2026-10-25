"use client";

import { useEffect } from "react";
import { buttonClass, Icon, ICONS } from "@/components/ui";

/** Opens the print dialog once the page is shown, and offers a button to print again. */
export function AutoPrint() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 300);
    return () => clearTimeout(t);
  }, []);
  return (
    <button onClick={() => window.print()} className={buttonClass("dark")}>
      <Icon d={ICONS.print} />
      Print
    </button>
  );
}
