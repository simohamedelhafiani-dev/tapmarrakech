// Reads the text of a PDF or TXT file in the browser, for the WhatsApp AI
// assistant's reference documents. Only the text is sent to the server.
// pdf.js is loaded on demand so it never weighs on the rest of the app.

export const MAX_DOCUMENT_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENT_CHARS = 40_000;

export type ExtractedDocument = { fileName: string; fileType: 'pdf' | 'txt'; content: string; truncated: boolean };

export function documentTypeOf(file: File): 'pdf' | 'txt' | null {
  const name = file.name.toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (file.type.startsWith('text/') || name.endsWith('.txt')) return 'txt';
  return null;
}

async function pdfText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  let length = 0;
  for (let n = 1; n <= pdf.numPages && length <= MAX_DOCUMENT_CHARS; n += 1) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let line = '';
    for (const item of content.items) {
      if (!('str' in item)) continue;
      line += item.str;
      if (item.hasEOL) { lines.push(line); line = ''; } else if (item.str && !item.str.endsWith(' ')) line += ' ';
    }
    if (line) lines.push(line);
    const text = lines.join('\n');
    pages.push(text);
    length += text.length;
  }
  await pdf.destroy();
  return pages.join('\n\n');
}

/** Throws an Error with a message meant for the merchant when the file cannot be used. */
export async function extractDocumentText(file: File): Promise<ExtractedDocument> {
  const fileType = documentTypeOf(file);
  if (!fileType) throw new Error('Format non pris en charge : choisissez un fichier PDF ou TXT.');
  if (file.size > MAX_DOCUMENT_FILE_BYTES) throw new Error('Fichier trop lourd (10 Mo maximum).');
  let raw: string;
  try {
    raw = fileType === 'pdf' ? await pdfText(file) : await file.text();
  } catch {
    throw new Error('Impossible de lire ce fichier. Vérifiez qu’il n’est pas protégé par un mot de passe.');
  }
  const content = raw.replace(/\r\n?/g, '\n').replace(/[ \t\u00A0]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (!content) {
    throw new Error(fileType === 'pdf'
      ? 'Aucun texte trouvé dans ce PDF (c’est sans doute une image scannée). Envoyez plutôt un PDF avec du texte, ou un fichier TXT.'
      : 'Ce fichier est vide.');
  }
  return { fileName: file.name.slice(0, 120), fileType, content: content.slice(0, MAX_DOCUMENT_CHARS), truncated: content.length > MAX_DOCUMENT_CHARS };
}
