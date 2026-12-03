import { createZip } from '@features/projects/data';

const readBlob = (blob: Blob): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });

describe('createZip', () => {
  it('builds a store-method zip blob with local, central and end records', async () => {
    const entries = [
      { name: 'primeira.txt', data: new TextEncoder().encode('hello') },
      { name: 'segunda.txt', data: new TextEncoder().encode('world') },
    ];

    const blob = createZip(entries);
    const bytes = new Uint8Array(await readBlob(blob));
    const view = new DataView(bytes.buffer);

    expect(blob.type).toBe('application/zip');
    expect(view.getUint32(0, true)).toBe(0x04034b50);

    const endSignature = 0x06054b50;
    expect(view.getUint32(bytes.length - 22, true)).toBe(endSignature);
    expect(view.getUint16(bytes.length - 14, true)).toBe(entries.length);

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('primeira.txt');
    expect(text).toContain('segunda.txt');
  });

  it('handles empty archives', async () => {
    const blob = createZip([]);
    const bytes = new Uint8Array(await readBlob(blob));
    const view = new DataView(bytes.buffer);

    expect(bytes.length).toBe(22);
    expect(view.getUint16(bytes.length - 14, true)).toBe(0);
  });
});
