/** Boutons à choix unique (plus pratiques qu'une liste sur téléphone). */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="mb-3.5">
      <span className="block text-xs font-medium text-slate-600 mb-1.5">{label}</span>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(options) as T[]).map(k => (
          <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}
            className={`text-sm px-3 py-1.5 rounded-full border transition-colors ${value === k ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
            {options[k]}
          </button>
        ))}
      </div>
    </div>
  )
}
