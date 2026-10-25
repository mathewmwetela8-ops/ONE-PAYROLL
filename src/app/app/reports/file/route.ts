import { requireBusiness } from "@/lib/auth";
import { buildFile, parseSpec } from "@/lib/reports";

/** Any report as a PDF (or ?format=csv for Excel). ?download saves it; otherwise it opens in the browser. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const spec = parseSpec(q);
  if (!spec) return new Response("Not found", { status: 404 });
  const { business } = await requireBusiness();
  const file = await buildFile(business, spec, q.get("format") === "csv" ? "csv" : "pdf");
  if (!file) return new Response("Not found, or not approved yet", { status: 404 });
  const disposition = q.has("download") || file.contentType === "text/csv" ? "attachment" : "inline";
  return new Response(file.bytes as BodyInit, {
    headers: {
      "Content-Type": file.contentType === "text/csv" ? "text/csv; charset=utf-8" : file.contentType,
      "Content-Disposition": `${disposition}; filename="${file.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
