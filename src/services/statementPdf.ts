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
      const rows = new Map<number, Array<{ x: number; text: string }>>();

      for (const rawItem of content.items) {
        const item = rawItem as TextItemLike;
        const str = (item.str ?? "").trim();
        if (!str) continue;

        const y = Math.round((item.transform?.[5] ?? 0) / 3) * 3;
        const x = item.transform?.[4] ?? 0;
        const bucket = rows.get(y) ?? [];
        bucket.push({ x, text: str });
        rows.set(y, bucket);
      }

      const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
      const lines = sortedY.map((y) => {
        const cols = rows.get(y)!.sort((a, b) => a.x - b.x);
        return cols.map((c) => c.text).join(" ");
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
