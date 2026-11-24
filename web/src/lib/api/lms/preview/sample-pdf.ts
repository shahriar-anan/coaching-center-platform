/**
 * A small real PDF made in the browser, so the preview's material items open in the real PDF viewer without a file on the server.
 * Two pages of plain text in Helvetica. Only ASCII is used: the standard PDF fonts have no Bangla glyphs.
 */
export function samplePdf(title: string, pages = 2): Blob {
  const safe = title.replace(/[^\x20-\x7e]/g, "").replace(/[()\\]/g, "") || "Course material";
  const objects: string[] = [];
  const pageIds: number[] = [];
  // 1: catalog, 2: pages, 3: font, then a page and its content per page.
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  for (let p = 0; p < pages; p++) {
    const pageId = 4 + p * 2;
    const contentId = pageId + 1;
    pageIds.push(pageId);
    const lines = [
      `BT /F1 22 Tf 60 760 Td (${safe}) Tj ET`,
      `BT /F1 12 Tf 60 730 Td (Sample material - page ${p + 1} of ${pages}) Tj ET`,
      ...Array.from({ length: 18 }, (_, i) => `BT /F1 11 Tf 60 ${690 - i * 28} Td (${i + 1}. A line of the handout, shown so the viewer has something to draw.) Tj ET`),
    ].join("\n");
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${lines.length} >>\nstream\n${lines}\nendstream`;
  }
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages} >>`;

  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = body.length;
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = body.length;
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    body += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([body], { type: "application/pdf" });
}
