/** A PNG file of `width × height` pixels, black in the left half and white in the right, for upload tests. */
export async function pictureFile(width = 2, height = 1): Promise<File> {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('no 2D canvas context');
  }
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#000';
  context.fillRect(0, 0, Math.ceil(width / 2), height);
  return new File([await canvas.convertToBlob({ type: 'image/png' })], 'picture.png', { type: 'image/png' });
}
