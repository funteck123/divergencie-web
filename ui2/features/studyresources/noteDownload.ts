/** TKT-0584: a lecture note as a PDF, built in the browser from its page pictures, so it downloads without opening the whiteboard. */
export async function downloadNote(id: string, title: string): Promise<void> {
  const res = await fetch(`/api/dcnotes?id=${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`note ${res.status}`);
  const note = (await res.json()) as { pages?: { id: string }[]; objs?: { t: string; asset?: string; pg?: string }[] };
  const order = (note.pages ?? []).map((p) => p.id);
  const pictures = (note.objs ?? []).filter((o) => o.t === "img" && o.asset).sort((a, b) => order.indexOf(a.pg ?? "") - order.indexOf(b.pg ?? ""));
  if (pictures.length === 0) throw new Error("this note has no pages");
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  for (const o of pictures) {
    const file = await fetch(`/api/wb/asset?id=${encodeURIComponent(o.asset!)}`);
    if (!file.ok) throw new Error(`page ${file.status}`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const image = bytes[0] === 0x89 ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    const height = (595 * image.height) / image.width; // A4 width, the picture's own shape
    pdf.addPage([595, height]).drawImage(image, { x: 0, y: 0, width: 595, height });
  }
  const url = URL.createObjectURL(new Blob([(await pdf.save()) as BlobPart], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.replace(/[^\w .&()-]+/g, " ").replace(/\s+/g, " ").trim() || "note"}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
