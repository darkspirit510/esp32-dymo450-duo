import type { Translator } from '../i18n/Translator.ts';
import type { LocalizedName } from '../media/LocalizedName.ts';
import type { Media } from '../media/Media.ts';

/** A catalogue name in the UI language, falling back to English. */
export function localName(name: LocalizedName, t: Translator): string {
  return (t.language === 'en' ? undefined : name[t.language]) ?? name.en;
}

/** "12 mm" or "28 × 89 mm". */
export function mediaSize(media: Media, t: Translator): string {
  if (media.kind === 'tape') {
    return t.t('media.tapeSize', { width: media.widthMm });
  }
  return t.t('media.paperSize', { across: media.sizeMm[0], along: media.sizeMm[1] });
}

/** "12 mm tape" or "Address · 28 × 89 mm". No product numbers. */
export function mediaTitle(media: Media, t: Translator): string {
  const name = localName(media.name, t);
  return media.kind === 'tape' ? name : t.t('media.paperTitle', { name, size: mediaSize(media, t) });
}
