/** Stroke paths on a 24 × 24 grid. */
const PATHS = {
  'gear':
    'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  'close': 'M6 6l12 12M18 6L6 18',
  'align-left': 'M4 6h16M4 10h10M4 14h16M4 18h10',
  'align-center': 'M4 6h16M7 10h10M4 14h16M7 18h10',
  'align-right': 'M4 6h16M10 10h10M4 14h16M10 18h10',
  'align-center-block': 'M7 6h10M7 10h7M7 14h10M7 18h7',
  'align-top': 'M4 4h16M9 8h6M9 12h6',
  'align-middle': 'M4 4h16M9 10h6M9 14h6M4 20h16',
  'align-bottom': 'M9 12h6M9 16h6M4 20h16',
  'image': 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01',
  'image-left': 'M3 7h7v10H3zM13 9h8M13 15h8',
  'image-right': 'M14 7h7v10h-7zM3 9h8M3 15h8',
  'text': 'M5 6V4h14v2M12 4v16M9 20h6',
  'line': 'M4 12h16',
  'to-front': 'M8 8h12v12H8zM4 4h12v2M4 4v12h2',
  'to-back': 'M4 4h12v12H4zM18 8h2v12H8v-2',
  'duplicate': 'M9 9h11v11H9zM5 15H4V4h11v1',
  'lock': 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  'unlock': 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.5-2',
  'delete': 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  'undo': 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-4',
  'redo': 'M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h4',
} as const;

interface IconProps {
  name: keyof typeof PATHS;
}

export function Icon({ name }: IconProps) {
  return (
    <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
