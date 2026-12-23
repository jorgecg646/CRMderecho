/**
 * Generador minimalista de PDF 1.4 válido sin dependencias externas.
 * Permite crear documentos jurídicos ficticios legibles por navegadores y Gemini.
 */
function escapePdfText(input: string): string {
  // Normalizamos acentos/caracteres Latin-1 básicos a ASCII/Latin-1 seguros para WinAnsiEncoding
  const normalized = input
    .replace(/€/g, "EUR")
    .replace(/[–—]/g, "-")
    .replace(/[«»""]/g, '"')
    .replace(/['']/g, "'");
  return normalized
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function encodeWinAnsi(str: string): Buffer {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code === 0x0a || code === 0x0d || (code >= 0x20 && code <= 0xff)) {
      bytes.push(code);
    } else {
      bytes.push(0x3f); // '?'
    }
  }
  return Buffer.from(bytes);
}

export function buildSimplePdf(title: string, lines: string[]): Buffer {
  const contentLines: string[] = [
    "BT",
    "/F2 14 Tf",
    "50 785 Td",
    `(${escapePdfText(title)}) Tj`,
    "/F1 10 Tf",
    "0 -26 Td",
    "14 TL",
  ];

  for (const line of lines) {
    if (line === "") {
      contentLines.push("T*");
    } else {
      contentLines.push(`(${escapePdfText(line)}) Tj T*`);
    }
  }
  contentLines.push("ET");

  const streamContent = encodeWinAnsi(contentLines.join("\n"));

  const objects: Buffer[] = [
    Buffer.from("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n", "ascii"),
    Buffer.from("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n", "ascii"),
    Buffer.from(
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
      "ascii",
    ),
    Buffer.from(
      "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
      "ascii",
    ),
    Buffer.from(
      "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
      "ascii",
    ),
    Buffer.concat([
      Buffer.from(`6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n`, "ascii"),
      streamContent,
      Buffer.from("\nendstream\nendobj\n", "ascii"),
    ]),
  ];

  const header = Buffer.from("%PDF-1.4\n%\xff\xff\xff\xff\n", "binary");
  const offsets: number[] = [0];
  let cursor = header.length;

  for (const obj of objects) {
    offsets.push(cursor);
    cursor += obj.length;
  }

  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF\n`;
  return Buffer.concat([header, ...objects, Buffer.from(xref + trailer, "ascii")]);
}
