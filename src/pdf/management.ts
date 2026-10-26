// The management report as one PDF: a cover with the month's headline figures, what to know and a
// contents list, then every report in turn. Shares the table drawing with the single reports.
import type { ManagementPack } from "../reports/management";
import { A4, FOREST, GREEN, HEADER_H, LINE, MARGIN, MINT, MUTED, SUN, footer, header, newPdf, right, text } from "./brand";
import { drawTable } from "./report";

export async function managementPdf(pack: ManagementPack, prepared: string): Promise<Uint8Array> {
  const { pdf, fonts: f } = await newPdf(`${pack.title} - ${pack.monthLabel}`, pack.business);
  const cover = pdf.addPage(A4);
  const [W, H] = A4;
  header(cover, f, { kicker: "MANAGEMENT REPORT", title: pack.business, sub: pack.businessIds.join("  ·  ") || null });

  let y = H - HEADER_H - 46;
  text(cover, pack.title, MARGIN, y, 24, f.bold);
  y -= 22;
  text(cover, `${pack.monthLabel} · prepared ${prepared}`, MARGIN, y, 11, f.regular, MUTED);
  y -= 26;

  // Headline figures, two to a row.
  const gap = 12;
  const tileW = (W - 2 * MARGIN - gap) / 2;
  const tileH = 64;
  pack.highlights.forEach((h, i) => {
    const x = MARGIN + (i % 2) * (tileW + gap);
    const top = y - Math.floor(i / 2) * (tileH + gap);
    cover.drawRectangle({ x, y: top - tileH, width: tileW, height: tileH, color: MINT, borderColor: LINE, borderWidth: 1 });
    cover.drawRectangle({ x, y: top - tileH, width: 4, height: tileH, color: i === 5 ? SUN : GREEN });
    text(cover, h.label.toUpperCase(), x + 14, top - 18, 7.5, f.bold, MUTED, tileW - 24);
    text(cover, h.value, x + 14, top - 40, 17, f.bold, FOREST, tileW - 24);
    if (h.note) text(cover, h.note, x + 14, top - 55, 8, f.regular, MUTED, tileW - 24);
  });
  y -= Math.ceil(pack.highlights.length / 2) * (tileH + gap) + 16;

  if (pack.points.length) {
    text(cover, "What to know", MARGIN, y, 13, f.bold);
    y -= 18;
    for (const p of pack.points) {
      cover.drawCircle({ x: MARGIN + 3, y: y + 3, size: 2.2, color: GREEN });
      text(cover, p, MARGIN + 12, y, 9.5, f.regular, FOREST, W - 2 * MARGIN - 12);
      y -= 15;
    }
    y -= 12;
  }

  const contentsY = y;
  const starts: number[] = [];
  const pages = [cover];
  for (const t of pack.sections) {
    starts.push(pages.length + 1);
    pages.push(...drawTable(pdf, f, t));
  }

  // Contents, now that every section's first page is known.
  y = contentsY;
  text(cover, "In this report", MARGIN, y, 13, f.bold);
  y -= 18;
  pack.sections.forEach((t, i) => {
    if (y < 70) return;
    text(cover, t.title, MARGIN, y, 9.5, f.regular, FOREST, W - 2 * MARGIN - 60);
    right(cover, `page ${starts[i]}`, W - MARGIN, y, 9.5, f.bold, MUTED);
    cover.drawLine({ start: { x: MARGIN, y: y - 5 }, end: { x: W - MARGIN, y: y - 5 }, thickness: 0.5, color: LINE });
    y -= 16;
  });

  pages.forEach((p, i) =>
    footer(p, f, `${pack.title} · ${pack.monthLabel}`, `Page ${i + 1} of ${pages.length} · Made with OnePayroll by One Digital`),
  );
  return pdf.save();
}
