interface Props<T> {
  label: string
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: Props<T>) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}
