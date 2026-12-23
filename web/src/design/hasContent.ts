import type { Design } from './Design.ts';

/**
 * The Design holds something a reset would lose: any text, QR data or picture, or an Element the user added
 * (one without a Field). An empty Design or an untouched Template has none.
 */
export function hasContent(design: Design): boolean {
  return design.elements.some((element) => {
    if (element.field === undefined) {
      return true;
    }
    switch (element.kind) {
      case 'text':
        // An untouched prefill (`null`) is the Template's, not the user's.
        return element.text !== null && element.text.trim() !== '';
      case 'image':
        return element.picture !== undefined;
      case 'barcode':
        return element.data !== '';
      case 'line':
        return false;
    }
  });
}
