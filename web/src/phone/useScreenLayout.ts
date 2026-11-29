import { useEffect, useState } from 'preact/hooks';
import { screenLayout, type ScreenLayout } from './screenLayout.ts';

/**
 * The layout for the current viewport, following resizes and turns. Phone browsers resize only the
 * visual viewport for the on-screen keyboard, so typing never switches the layout.
 */
export function useScreenLayout(): ScreenLayout {
  const [layout, setLayout] = useState<ScreenLayout>(() => screenLayout(window.innerWidth, window.innerHeight));
  useEffect(() => {
    const update = () => setLayout(screenLayout(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', update);
    update();
    return () => window.removeEventListener('resize', update);
  }, []);
  return layout;
}
