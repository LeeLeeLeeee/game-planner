const PATHS = {
  board: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 3a9 9 0 100 18 9 9 0 000-18z',
  world: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  story: 'M4 6h16M4 12h10M4 18h13',
  items: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  level: 'M3 18l5-6 4 3 5-9 4 4M3 21h18',
  make: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3',
  down: 'M6 9l6 6 6-6',
  time: 'M3 18h18M5 18V9M10 18V5M15 18v-7M20 18V3',
  stages: 'M3 19h4v-4h5v-4h5V7h4',
  fork: 'M12 21v-5M12 16L6 11M12 16l6-5M6 11V7M18 11V7M6 7l6-4M18 7l-6-4',
  regions: 'M4 7l5-3 6 3 5-3v13l-5 3-6-3-5 3zM9 4v13M15 7v13',
  days: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l4 2',
  rooms: 'M3 5h7v6H3zM14 3h7v6h-7zM14 14h7v6h-7zM10 8h4M17.5 9v5',
  free: 'M4 4h4v4H4zM16 7h4v4h-4zM7 16h4v4H7zM8 6l8 3M17 11l-7 6'
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
