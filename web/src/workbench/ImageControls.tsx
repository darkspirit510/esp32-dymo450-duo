import { Fragment, type JSX } from 'preact';
import type { ImageSide } from '../design/DesignImage.ts';
import { decodeImageFile } from '../image/decodeImageFile.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import { bandMm } from '../media/dots.ts';
import { DotsCanvas } from './DotsCanvas.tsx';
import { Icon } from './Icon.tsx';
import { labelColours } from './tapeColours.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

/** What the file picker offers; on a phone it also offers the camera and the photo library. */
const ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml';
/** The smallest height the slider offers. */
const MIN_IMAGE_MM = 2;
const SIDES: readonly [ImageSide, MessageKey, 'image-left' | 'image-right'][] = [
  ['left', 'image.left', 'image-left'],
  ['right', 'image.right', 'image-right'],
];

interface ImageControlsProps {
  state: WorkbenchState;
  /** The phone's Image sheet: each control on a row of its own under a caption, with 44 px targets (CSS). */
  labelled?: boolean;
}

/**
 * The Image controls: Image… to add one; with an Image, its thumbnail, the end it docks to, its height,
 * Photo, Replace and Delete. They act on the one Image, so nothing on the label needs selecting.
 */
export function ImageControls({ state, labelled = false }: ImageControlsProps) {
  const t = useI18n();
  const image = state.design.value.image;
  const placed = state.layout.value.image;
  const dots = state.imageDots();
  const media = state.media.value;
  const band = bandMm(media);
  const colours = labelColours(media.kind, state.tapeType.value);

  const pick = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    // Cleared, so picking the same file again still reports a change.
    input.value = '';
    if (file === undefined) {
      return;
    }
    try {
      state.addImage(await decodeImageFile(file));
    } catch {
      state.rejectImage();
    }
  };
  /** A button that opens the file picker. `iconOnly` keeps the toolbar on one row; the text still names it. */
  const fileButton = (key: MessageKey, iconOnly = false) => (
    <label class="btn file-button" title={t.t(key)}>
      <input type="file" class="visually-hidden" accept={ACCEPT} onChange={(event) => void pick(event.currentTarget)} />
      {iconOnly && <Icon name="image" />}
      <span class={iconOnly ? 'visually-hidden' : undefined}>{t.t(key)}</span>
    </label>
  );
  const unreadable = state.imageUnreadable.value && (
    <span class="image-error" role="alert">
      {t.t('image.unreadable')}
    </span>
  );

  const controls: readonly (readonly [MessageKey, JSX.Element])[] =
    image === null
      ? [['image.label', fileButton('image.add', !labelled)]]
      : [
          [
            'image.label',
            <span class="group">
              {dots !== null && <DotsCanvas mask={dots} colour={colours.ink} class="image-thumb" style={{ background: colours.tape }} />}
              {fileButton('image.replace')}
              <button type="button" class="btn" aria-label={t.t('image.remove')} title={t.t('image.remove')} onClick={() => state.removeImage()}>
                <Icon name="close" />
              </button>
            </span>,
          ],
          [
            'image.side',
            <span class="segmented" role="group" aria-label={t.t('image.side')}>
              {SIDES.map(([side, key, icon]) => (
                <button
                  key={side}
                  type="button"
                  class="btn"
                  aria-label={t.t(key)}
                  title={t.t(key)}
                  aria-pressed={image.side === side}
                  onClick={() => state.editImage({ side })}
                >
                  <Icon name={icon} />
                </button>
              ))}
            </span>,
          ],
          [
            'image.size',
            <span class="group">
              <input
                type="range"
                class="image-size"
                aria-label={t.t('image.size')}
                min={MIN_IMAGE_MM}
                max={band}
                step={0.1}
                value={Math.min(image.heightMm, band)}
                onInput={(event) => state.editImage({ heightMm: Number(event.currentTarget.value) })}
              />
              <output class="image-size-value">{t.t('image.sizeValue', { size: t.number(placed?.height ?? 0, 1) })}</output>
            </span>,
          ],
          [
            'image.photo',
            <button
              type="button"
              class="btn"
              aria-pressed={image.photo}
              title={t.t('image.photoHint')}
              onClick={() => state.editImage({ photo: !image.photo })}
            >
              {t.t('image.photo')}
            </button>,
          ],
        ];

  if (labelled) {
    return (
      <div class="format-rows">
        {controls.map(([caption, control]) => (
          <div key={caption} class="format-row">
            <span class="caption">{t.t(caption)}</span>
            {control}
          </div>
        ))}
        {unreadable}
      </div>
    );
  }
  return (
    <span class="group image-controls" role="group" aria-label={t.t('image.label')}>
      {controls.map(([caption, control]) => (
        <Fragment key={caption}>{control}</Fragment>
      ))}
      {unreadable}
    </span>
  );
}
