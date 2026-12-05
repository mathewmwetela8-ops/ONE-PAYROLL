"use client";

import { useRouter } from "next/navigation";
import { SearchBar } from "./search";

/** The web app's search bar: opens results without reloading the page. */
export function AppSearch({ role }: { role: string }) {
  const router = useRouter();
  return <SearchBar role={role} go={(href) => router.push(href)} />;
}
