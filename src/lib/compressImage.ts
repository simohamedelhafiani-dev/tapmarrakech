// Shrinks an image in the browser before upload. Outputs stay PNG or JPEG, which Apple and
// Google Wallet accept. Any failure, or no gain, keeps the original file.
const LIMITS = {
  // Logos keep PNG (sharp edges, transparency).
  logo: { maxEdge: 660, targetBytes: 150_000 },
  photo: { maxEdge: 1600, targetBytes: 200_000 },
};

export async function compressImage(file: File, kind: keyof typeof LIMITS): Promise<File> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return file;
  try {
    const { maxEdge, targetBytes } = LIMITS[kind];
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= targetBytes) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.imageSmoothingQuality = 'high';

    const type = kind === 'logo' && file.type !== 'image/jpeg' ? 'image/png' : 'image/jpeg';
    if (type === 'image/jpeg') {
      context.fillStyle = '#FFFFFF';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const encode = (quality?: number) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality));
    let blob = await encode(0.86);
    // Quality comes first: never go below 0.74, even if the target is not reached.
    for (const quality of [0.8, 0.74]) {
      if (type !== 'image/jpeg' || !blob || blob.size <= targetBytes) break;
      blob = await encode(quality);
    }
    if (!blob || blob.size >= file.size) return file;
    const extension = type === 'image/png' ? 'png' : 'jpg';
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${extension}`, { type });
  } catch {
    return file;
  }
}
