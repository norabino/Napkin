// Recadre une image au centre en carré et la réduit (JPEG) avant envoi :
// la photo de profil pèse ~20-40 Ko au lieu de plusieurs Mo.
export async function toSquareJpeg(file: File, size = 256, quality = 0.85): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Le fichier doit être une image.');

  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Traitement de l\'image impossible.');

  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', quality);
}

// Recadre une image au format 4:3 (centrée) et la réduit en JPEG : photo de recette ~60-150 Ko.
export async function toCoverJpeg(file: File, width = 800, height = 600, quality = 0.82): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Le fichier doit être une image.');

  const bitmap = await createImageBitmap(file);
  const ratio = width / height;
  const sw = Math.min(bitmap.width, bitmap.height * ratio);
  const sh = sw / ratio;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Traitement de l\'image impossible.');

  ctx.drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, width, height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', quality);
}
