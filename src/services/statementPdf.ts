export class PdfPasswordRequiredError extends Error {
  constructor(message = "This PDF statement is password-protected.") {
    super(message);
    this.name = "PdfPasswordRequiredError";
  }
}

interface TextItemLike {
  str?: string;
  transform?: number[];
}

export async function extractStatementPdfText(
  file: File,
  password?: string
): Promise<{ text: string; pageCount: number }> {
  const pdfjs = await import("pdfjs-dist");
  const workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({
    data,
    password: password?.trim() ? password.trim() : undefined,
  });

  try {
    const doc = await loadingTask.promise;
    const pageTexts: string[] = [];

    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const content = await page.getTextContent();
      const rawItems: Array<{ x: number; y: number; text: string }> = [];

      for (const rawItem of content.items) {
        const item = rawItem as TextItemLike;
        const str = (item.str ?? "").trim();
        if (!str) continue;

        rawItems.push({
          x: item.transform?.[4] ?? 0,
          y: item.transform?.[5] ?? 0,
          text: str,
        });
      }

      rawItems.sort((a, b) => b.y - a.y || a.x - b.x);

      const clusters: Array<{ y: number; items: Array<{ x: number; text: string }> }> = [];
      for (const item of rawItems) {
        const last = clusters[clusters.length - 1];
        if (last && Math.abs(last.y - item.y) <= 2.5) {
          last.items.push({ x: item.x, text: item.text });
        } else {
          clusters.push({ y: item.y, items: [{ x: item.x, text: item.text }] });
        }
      }

      const lines = clusters.map((cluster) => {
        cluster.items.sort((a, b) => a.x - b.x);
        return cluster.items.map((c) => c.text).join(" ");
      });
      pageTexts.push(lines.join("\n"));
    }

    return {
      text: pageTexts.join("\n"),
      pageCount: doc.numPages,
    };
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    if (name === "PasswordException") {
      throw new PdfPasswordRequiredError();
    }
    throw err;
  }
}
