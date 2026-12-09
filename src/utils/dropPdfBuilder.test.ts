import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleJpegPagesToPdf } from './dropPdfBuilder.ts';

test('assembleJpegPagesToPdf generates valid multi-page PDF 1.4 with DCTDecode image streams', () => {
  const fakeJpeg1 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const fakeJpeg2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const fakeJpeg3 = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0xff, 0xd9]);

  const pdfBytes = assembleJpegPagesToPdf([
    { jpegBytes: fakeJpeg1, widthPx: 900, heightPx: 1200 },
    { jpegBytes: fakeJpeg2, widthPx: 1000, heightPx: 1000 },
    { jpegBytes: fakeJpeg3, widthPx: 800, heightPx: 1000 },
  ]);

  const text = Buffer.from(pdfBytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'), 'PDF header missing');
  assert.ok(text.includes('/Type /Pages /Count 3'), 'Pages count mismatch');
  assert.ok(text.includes('/Kids [3 0 R 6 0 R 9 0 R]'), 'Kids references mismatch');
  assert.equal((text.match(/\/Filter \/DCTDecode/g) || []).length, 3, 'Expected 3 JPEG image streams');
  assert.ok(text.includes('xref\n0 12\n'), 'xref header mismatch');
  assert.ok(text.includes('trailer\n<< /Size 12 /Root 1 0 R >>'), 'trailer mismatch');
  assert.ok(text.endsWith('%%EOF\n'), 'EOF marker missing');
});
