/** Small drawn marks for the kind of an event, in the manner of a genealogist's register (* born, ⚭ married, † died). */
export const KIND_LABEL: Record<string, string> = {
  birth: 'Birth',
  marriage: 'Marriage',
  death: 'Death',
  move: 'Move',
  work: 'Work',
  war: 'War',
  school: 'School',
  other: 'Other',
}
export const KIND_PLURAL: Record<string, string> = {
  birth: 'Births',
  marriage: 'Marriages',
  death: 'Deaths',
  move: 'Moves',
  work: 'Work',
  war: 'War',
  school: 'School',
  other: 'Other',
}

const PATHS: Record<string, React.ReactNode> = {
  birth: <path d="M8 2.2v11.6M3 5.1l10 5.8M13 5.1 3 10.9" />,
  marriage: (
    <>
      <circle cx="5.9" cy="8" r="3.6" />
      <circle cx="10.1" cy="8" r="3.6" />
    </>
  ),
  death: <path d="M8 1.8v12.6M4.4 5.4h7.2" />,
  move: <path d="M2.2 8h11M9.4 4.3 13.2 8l-3.8 3.7" />,
  work: (
    <>
      <rect x="2.2" y="5.2" width="11.6" height="8" rx="1.2" />
      <path d="M5.8 5.2V3.6c0-.5.4-.9.9-.9h2.6c.5 0 .9.4.9.9v1.6M2.2 8.8h11.6" />
    </>
  ),
  war: <path d="M2.6 2.6 13 13M13.4 2.6 3 13M10.6 13.4 13.4 10.6M2.6 10.6l2.8 2.8" />,
  school: <path d="M8 4.4C6.6 3.3 4.6 2.8 2 2.9v9.6c2.6-.1 4.6.4 6 1.5 1.4-1.1 3.4-1.6 6-1.5V2.9c-2.6-.1-4.6.4-6 1.5Zm0 0v9.6" />,
  other: <circle cx="8" cy="8" r="2.4" />,
}

export function KindGlyph({ kind, className = '' }: { kind: string; className?: string }) {
  return (
    <svg className={`glyph ${className}`} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      {PATHS[kind] || PATHS.other}
    </svg>
  )
}
