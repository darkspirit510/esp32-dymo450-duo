import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useI18n } from '../i18n/I18nContext.ts';
import type { Media } from '../media/Media.ts';
import { templatesFor } from '../templates/catalogue.ts';
import { FlyoutOpener } from './FlyoutOpener.ts';
import type { FlyoutPosition } from './FlyoutPosition.ts';
import { localName } from './mediaText.ts';
import { TemplateFlyout } from './TemplateFlyout.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

/** The same query that turns the sidebar into a strip under the top bar (app.css). */
const STRIP_QUERY = '(orientation: portrait), (max-width: 900px)';
/** Room between an entry and its flyout, in CSS px. */
const FLYOUT_GAP_PX = 4;

interface TemplatedMediaEntryProps {
  state: WorkbenchState;
  media: Media;
  /** The entry's own button content: thumbnail, name and size. */
  children: ComponentChildren;
  /** The entry's button props: pressed state and label. */
  pressed: boolean;
  label: string;
}

/**
 * A paper Media in the Workbench's picker, with its "{n} templates ›" badge and Template flyout. Hovering about
 * 0.3 s (mouse) or pressing and holding about 0.45 s (finger) opens the flyout, and so does the badge; a plain click
 * or tap still only selects the Media. The flyout sits beside the entry in the sidebar and under it in the strip.
 */
export function TemplatedMediaEntry({ state, media, children, pressed, label }: TemplatedMediaEntryProps) {
  const t = useI18n();
  const wrap = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<FlyoutPosition | null>(null);
  const opener = useMemo(
    () =>
      new FlyoutOpener((open) => {
        setPosition(open ? flyoutPosition(wrap.current) : null);
      }),
    [],
  );
  useEffect(() => () => opener.dispose(), [opener]);
  const open = position !== null;
  // Escape or a press anywhere else closes it.
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        opener.close();
      }
    };
    const onPress = (event: PointerEvent) => {
      if (event.target instanceof Node && wrap.current?.contains(event.target) !== true) {
        opener.close();
      }
    };
    // It sits fixed where its entry was: scrolling the picker or the page would leave it behind, so it closes.
    const onScroll = (event: Event) => {
      if (!(event.target instanceof Node) || wrap.current?.contains(event.target) !== true) {
        opener.close();
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPress);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPress);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [open, opener]);

  const heading = t.t('templates.heading', { media: localName(media.name, t) });
  return (
    <div
      class="media-entry-wrap"
      ref={wrap}
      onPointerEnter={(event) => opener.enter(event.pointerType)}
      onPointerLeave={(event) => opener.leave(event.pointerType)}
    >
      <button
        type="button"
        class="media-entry"
        aria-pressed={pressed}
        aria-label={label}
        onPointerDown={(event) => opener.down(event.pointerType, event.clientX, event.clientY)}
        onPointerMove={(event) => opener.move(event.clientX, event.clientY)}
        onPointerUp={() => opener.up()}
        onPointerCancel={() => opener.up()}
        // A hold opens the flyout instead of a menu or a text selection.
        onContextMenu={(event) => event.preventDefault()}
        onClick={() => {
          if (opener.takeClick()) {
            state.selectMedia(media);
          }
        }}
      >
        {children}
      </button>
      <button
        type="button"
        class="template-badge"
        aria-label={heading}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? opener.close() : opener.show())}
      >
        {t.t('templates.badge', { count: templatesFor(media).length })}
      </button>
      {position !== null && <TemplateFlyout state={state} media={media} position={position} onPicked={() => opener.close()} />}
    </div>
  );
}

/** Room kept free below the flyout, in CSS px. */
const VIEWPORT_MARGIN_PX = 12;
/** The flyout is never shorter than this; a low entry's flyout moves up instead. */
const MIN_FLYOUT_PX = 240;

/** Beside the entry in the sidebar, under it in the strip, in viewport px, and as tall as fits below that. */
function flyoutPosition(entry: HTMLElement | null): FlyoutPosition {
  const rect = entry?.getBoundingClientRect();
  if (rect === undefined) {
    return { left: 0, top: 0, maxHeight: window.innerHeight - VIEWPORT_MARGIN_PX };
  }
  const strip = window.matchMedia(STRIP_QUERY).matches;
  const left = strip ? rect.left : rect.right + FLYOUT_GAP_PX;
  const wanted = strip ? rect.bottom + FLYOUT_GAP_PX : rect.top;
  const top = Math.max(VIEWPORT_MARGIN_PX, Math.min(wanted, window.innerHeight - VIEWPORT_MARGIN_PX - MIN_FLYOUT_PX));
  return { left, top, maxHeight: window.innerHeight - VIEWPORT_MARGIN_PX - top };
}
