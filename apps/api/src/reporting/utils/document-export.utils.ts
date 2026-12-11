/**
 * Escapes CSV cells per RFC 4180 and neutralizes formula injection prefixes.
 */
export function escapeCsvCell(raw: string | number | bigint | null | undefined): string {
  if (raw === null || raw === undefined) {
    return '';
  }
  let text = String(raw);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsvDocument(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | number | bigint | null | undefined>>,
): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const bodyLines = rows.map((row) =>
    row.map((cell) => escapeCsvCell(cell)).join(','),
  );
  return [headerLine, ...bodyLines].join('\n') + '\n';
}

export interface PdfDocumentInput {
  title: string;
  subtitle?: string;
  lines: ReadonlyArray<string>;
  footer?: string;
}

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Generates a lightweight, standards-compliant PDF 1.4 binary buffer with
 * multi-page A4 pagination and accurate byte-offset xref table.
 */
export function buildPdfDocument(input: PdfDocumentInput): Buffer {
  const linesPerPage = 44;
  const pagesContent: string[][] = [];

  for (let i = 0; i < Math.max(1, input.lines.length); i += linesPerPage) {
    pagesContent.push(input.lines.slice(i, i + linesPerPage));
  }

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // 3: Font Helvetica
  // 4: Font Helvetica-Bold
  // For each page k (0..N-1):
  //   pageObjId = 5 + k*2
  //   contentObjId = 6 + k*2
  const objects: Array<{ id: number; body: string }> = [];
  const pageIds: number[] = [];

  for (let k = 0; k < pagesContent.length; k++) {
    const pageObjId = 5 + k * 2;
    const contentObjId = 6 + k * 2;
    pageIds.push(pageObjId);

    const streamLines: string[] = ['BT'];
    let y = 790;

    if (k === 0) {
      streamLines.push('/F2 16 Tf');
      streamLines.push(`50 ${y} Td`);
      streamLines.push(`(${escapePdfText(input.title)}) Tj`);
      y -= 20;

      if (input.subtitle) {
        streamLines.push('/F1 10 Tf');
        streamLines.push('0 -20 Td');
        streamLines.push(`(${escapePdfText(input.subtitle)}) Tj`);
        y -= 18;
      }

      streamLines.push('/F1 10 Tf');
      streamLines.push('0 -22 Td');
    } else {
      streamLines.push('/F2 11 Tf');
      streamLines.push(`50 ${y} Td`);
      streamLines.push(
        `(${escapePdfText(`${input.title} (Page ${k + 1}/${pagesContent.length})`)}) Tj`,
      );
      streamLines.push('/F1 10 Tf');
      streamLines.push('0 -24 Td');
    }

    const pageLines = pagesContent[k] ?? [];
    for (const line of pageLines) {
      streamLines.push(`(${escapePdfText(line)}) Tj`);
      streamLines.push('0 -15 Td');
    }

    if (input.footer && k === pagesContent.length - 1) {
      streamLines.push('0 -10 Td');
      streamLines.push('/F1 9 Tf');
      streamLines.push(`(${escapePdfText(input.footer)}) Tj`);
    }

    streamLines.push('ET');
    const stream = streamLines.join('\n');

    objects.push({
      id: pageObjId,
      body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`,
    });
    objects.push({
      id: contentObjId,
      body: `<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream`,
    });
  }

  const headerObjects: Array<{ id: number; body: string }> = [
    { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
    {
      id: 2,
      body: `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`,
    },
    {
      id: 3,
      body: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    },
    {
      id: 4,
      body: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    },
  ];

  const allObjects = [...headerObjects, ...objects].sort((a, b) => a.id - b.id);
  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let currentOffset = Buffer.byteLength(chunks[0]!, 'utf8');

  for (const obj of allObjects) {
    offsets.push(currentOffset);
    const serialized = `${obj.id} 0 obj\n${obj.body}\nendobj\n`;
    chunks.push(serialized);
    currentOffset += Buffer.byteLength(serialized, 'utf8');
  }

  const xrefOffset = currentOffset;
  const xrefLines = [
    `xref\n0 ${allObjects.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets
      .slice(1)
      .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`),
    `trailer\n<< /Size ${allObjects.length + 1} /Root 1 0 R >>\n`,
    `startxref\n${xrefOffset}\n%%EOF\n`,
  ];

  return Buffer.from([...chunks, ...xrefLines].join(''), 'utf8');
}
