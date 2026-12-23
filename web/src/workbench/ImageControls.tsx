import { Fragment, type JSX } from 'preact';
import type { ImageElement } from '../design/ImageElement.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { ImageUnreadable } from './ImageUnreadable.tsx';
import { PictureButton } from './PictureButton.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface ImageControlsProps {
  state: WorkbenchState;
  /** The Image they act on; without one (the phone's Image sheet) Choose picture… adds an Image. */
  image: ImageElement | null;
  /** The phone's Image sheet: each control on a row of its own, with 44 px targets (CSS). */
  labelled?: boolean;
}

/**
 * An Image's controls: Choose picture… (an empty slot) or Replace picture… · Remove picture · Sharp / Photo. Inline
 * in the toolbar row's context group for the selected Image, or as rows in the phone's Image sheet, which also
 * says when a picture couldn't be read.
 */
export function ImageControls({ state, image, labelled = false }: ImageControlsProps) {
  const t = useI18n();
  const empty = image?.picture === undefined;
  const choose = (
    <PictureButton
      state={state}
      name={t.t(empty ? 'image.choose' : 'image.replace')}
      onPicture={(source) => (image === null ? state.addImage(source) : state.setPicture(image.id, source))}
    />
  );
  const rows: JSX.Element[] =
    image === null
      ? [choose]
      : [
          <span class="group">
            {choose}
            <button type="button" class="btn" disabled={empty} onClick={() => state.removePicture(image.id)}>
              {t.t('image.remove')}
            </button>
          </span>,
          <span class="segmented">
            <button type="button" class="btn" aria-pressed={!image.photo} onClick={() => state.setImagePhoto(image.id, false)}>
              {t.t('image.sharp')}
            </button>
            <button type="button" class="btn" aria-pressed={image.photo} onClick={() => state.setImagePhoto(image.id, true)}>
              {t.t('image.photo')}
            </button>
          </span>,
        ];

  if (labelled) {
    return (
      <div class="format-rows">
        {rows.map((row, i) => (
          <div key={i} class="format-row">
            <span class="caption">{i === 0 ? t.t('image.label') : ''}</span>
            {row}
          </div>
        ))}
        <ImageUnreadable state={state} />
      </div>
    );
  }
  return (
    <>
      {rows.map((row, i) => (
        <Fragment key={i}>{row}</Fragment>
      ))}
    </>
  );
}
