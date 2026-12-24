/** Same bounded JPEG transport as NumisPath; not a background-removal implementation. */
export async function numisEdgeProcessingCopy(blob: Blob, signal: AbortSignal): Promise<string> {
  if (signal.aborted) throw new Error('NumisEdge cancelled. Original retained.');
  const uri = URL.createObjectURL(blob), canvas = document.createElement('canvas');
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const source = new Image();
      source.onload = () => resolve(source);
      source.onerror = () => reject(new Error('This browser could not decode the original. Original retained.'));
      source.src = uri;
    });
    if (signal.aborted || !image.naturalWidth || !image.naturalHeight) throw new Error('NumisEdge processing copy unavailable. Original retained.');
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Photograph transport is unavailable in this browser.');
    context.fillStyle = 'white'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const copy = canvas.toDataURL('image/jpeg', 0.9);
    if (copy.length > 3_000_000 || signal.aborted) throw new Error('NumisEdge processing copy exceeds the shared transport limit or was cancelled. Original retained.');
    return copy;
  } finally { URL.revokeObjectURL(uri); canvas.width = canvas.height = 1; }
}
