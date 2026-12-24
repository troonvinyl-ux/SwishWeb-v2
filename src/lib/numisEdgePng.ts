/** Read-only asset verification. Never resamples, masks or saves output pixels. */
export async function verifyNumisEdgePng(uri: string, signal: AbortSignal): Promise<void> {
  const response = await fetch(uri, { signal });
  if (!response.ok) throw new Error('NumisEdge PNG readback unavailable. Original retained; retry.');
  const blob = await response.blob(), header = new Uint8Array(await blob.slice(0, 24).arrayBuffer());
  if (blob.type.split(';')[0] !== 'image/png' || header.length !== 24 || ![137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => header[index] === value)) throw new Error('NumisEdge returned an unreadable PNG. Original retained.');
  const dimensions = new DataView(header.buffer), width = dimensions.getUint32(16), height = dimensions.getUint32(20);
  if (width < 32 || height < 32 || width > 1600 || height > 1600) throw new Error('NumisEdge PNG dimensions are outside the shared transport contract. Original retained.');
  const bitmap = await createImageBitmap(blob), canvas = document.createElement('canvas');
  try {
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Transparent PNG verification is unavailable in this browser.');
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let foreground = false, transparent = false;
    for (let index = 3; index < pixels.length && !(foreground && transparent); index += 4) { foreground ||= pixels[index] > 0; transparent ||= pixels[index] === 0; }
    if (!foreground || !transparent || signal.aborted) throw new Error('NumisEdge transparency could not be verified or preparation was cancelled. Original retained.');
  } finally { bitmap.close(); canvas.width = canvas.height = 1; }
}
