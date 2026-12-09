/**
 * Pure client-side PDF 1.4 builder that packages numbered JPEG pages into one
 * compact PDF for AI vision models (Gemini / ChatGPT / Claude) to bypass
 * 10-image chat attachment limits cleanly.
 */

export interface PdfJpegPage {
  jpegBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

const ASCII_ENCODER = new TextEncoder();

function encodeAscii(text: string): Uint8Array {
  return ASCII_ENCODER.encode(text);
}

function concatBytes(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const buffer = new ArrayBuffer(total);
  const out = new Uint8Array(buffer);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/**
 * Assembles one or more JPEG images (1 image per page) into a valid binary PDF 1.4.
 */
export function assembleJpegPagesToPdf(pages: PdfJpegPage[]): Uint8Array<ArrayBuffer> {
  if (pages.length === 0) {
    throw new Error('Выберите хотя бы одно фото для сборки PDF.');
  }

  // Object layout:
  // 1: Catalog
  // 2: Pages
  // For each page idx (0..N-1):
  //   pageObjId    = 3 + idx * 3
  //   contentObjId = 4 + idx * 3
  //   imageObjId   = 5 + idx * 3
  const pageObjIds = pages.map((_, idx) => 3 + idx * 3);

  const objects: Array<{ id: number; chunks: Uint8Array[] }> = [
    {
      id: 1,
      chunks: [encodeAscii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')],
    },
    {
      id: 2,
      chunks: [
        encodeAscii(
          `2 0 obj\n<< /Type /Pages /Count ${pages.length} /Kids [${pageObjIds
            .map((id) => `${id} 0 R`)
            .join(' ')}] >>\nendobj\n`
        ),
      ],
    },
  ];

  pages.forEach((page, idx) => {
    const safeW = Math.max(1, Math.round(page.widthPx));
    const safeH = Math.max(1, Math.round(page.heightPx));
    // Fit page width to standard ~595pt while keeping exact photo aspect ratio
    const ptW = 595;
    const ptH = Math.max(1, Math.round((safeH / safeW) * ptW));

    const pageObjId = 3 + idx * 3;
    const contentObjId = 4 + idx * 3;
    const imageObjId = 5 + idx * 3;
    const imageName = `Im${idx + 1}`;
    const streamCmd = `q ${ptW} 0 0 ${ptH} 0 0 cm /${imageName} Do Q`;

    objects.push({
      id: pageObjId,
      chunks: [
        encodeAscii(
          `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /${imageName} ${imageObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
        ),
      ],
    });

    objects.push({
      id: contentObjId,
      chunks: [
        encodeAscii(
          `${contentObjId} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}\nendstream\nendobj\n`
        ),
      ],
    });

    objects.push({
      id: imageObjId,
      chunks: [
        encodeAscii(
          `${imageObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${safeW} /Height ${safeH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
        ),
        page.jpegBytes,
        encodeAscii('\nendstream\nendobj\n'),
      ],
    });
  });

  // Binary comment line after %PDF-1.4 recommends 4 high-bit bytes
  const header = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]);
  const parts: Uint8Array[] = [header];
  let byteOffset = header.length;

  const offsets = new Map<number, number>();
  for (const obj of objects) {
    offsets.set(obj.id, byteOffset);
    for (const chunk of obj.chunks) {
      parts.push(chunk);
      byteOffset += chunk.length;
    }
  }

  const xrefOffset = byteOffset;
  const maxObjId = 2 + pages.length * 3;
  const xrefLines = [`xref\n0 ${maxObjId + 1}\n0000000000 65535 f \n`];
  for (let id = 1; id <= maxObjId; id++) {
    const off = offsets.get(id) ?? 0;
    xrefLines.push(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  xrefLines.push(
    `trailer\n<< /Size ${maxObjId + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );
  parts.push(encodeAscii(xrefLines.join('')));

  return concatBytes(parts);
}

function loadFileToImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Не удалось декодировать фото «${file.name}»`));
    };
    img.src = objectUrl;
  });
}

async function renderStampedJpegPage(
  file: File,
  oneBasedIndex: number,
  maxDim: number,
  quality: number
): Promise<PdfJpegPage> {
  const img = await loadFileToImage(file);
  const srcW = img.naturalWidth || img.width || 1000;
  const srcH = img.naturalHeight || img.height || 1000;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const targetW = Math.max(200, Math.round(srcW * scale));
  const targetH = Math.max(200, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Браузер не смог создать canvas 2D для подготовки PDF.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Stamp high-contrast `#N` badge so Vision AI reliably pairs every page number with `"photos": [N]`
  const badgeText = `#${oneBasedIndex}`;
  const fontSize = Math.max(28, Math.round(Math.min(targetW, targetH) * 0.055));
  ctx.font = `bold ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const textWidth = ctx.measureText(badgeText).width;
  const padX = Math.round(fontSize * 0.45);
  const padY = Math.round(fontSize * 0.28);
  const margin = Math.round(fontSize * 0.35);
  const boxW = Math.round(textWidth + padX * 2);
  const boxH = Math.round(fontSize + padY * 2);

  ctx.fillStyle = 'rgba(9, 9, 11, 0.92)';
  ctx.fillRect(margin, margin, boxW, boxH);
  ctx.strokeStyle = '#A3E635';
  ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.08));
  ctx.strokeRect(margin, margin, boxW, boxH);

  ctx.fillStyle = '#A3E635';
  ctx.textBaseline = 'top';
  ctx.fillText(badgeText, margin + padX, margin + padY);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(`Ошибка сжатия фото #${oneBasedIndex}`))),
      'image/jpeg',
      quality
    );
  });

  const buffer = await blob.arrayBuffer();
  return {
    jpegBytes: new Uint8Array(buffer),
    widthPx: targetW,
    heightPx: targetH,
  };
}

export interface BuildDropPdfOptions {
  maxDim?: number;
  quality?: number;
  onProgress?: (current: number, total: number) => void;
}

/**
 * Converts a list of photo Files into a numbered multi-page PDF Blob.
 */
export async function buildDropPdfFromFiles(
  files: File[],
  options: BuildDropPdfOptions = {}
): Promise<Blob> {
  if (files.length === 0) {
    throw new Error('Сначала выберите фотографии вещей.');
  }

  const maxDim = options.maxDim ?? 1024;
  const quality = options.quality ?? 0.78;
  const pages: PdfJpegPage[] = [];

  for (let i = 0; i < files.length; i++) {
    options.onProgress?.(i + 1, files.length);
    const page = await renderStampedJpegPage(files[i], i + 1, maxDim, quality);
    pages.push(page);
  }

  const pdfBytes = assembleJpegPagesToPdf(pages);
  return new Blob([pdfBytes], { type: 'application/pdf' });
}
