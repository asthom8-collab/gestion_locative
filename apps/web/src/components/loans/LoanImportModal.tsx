import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { ErrorAlert } from '../ui/ErrorAlert'
import { Field, inputCls } from '../ui/Field'
import { AlertCircle, CircleCheck } from '../icons'
import { useProperties } from '../../hooks/useProperties'
import { useImportLoan, useLoanPreview } from '../../hooks/useLoans'
import { useActionError } from '../../hooks/useActionError'
import { eur, fmtDate } from '../../lib/format'
import { LoanYearsTable } from './LoanYearsTable'
import type { Loan, LoanPreview } from '../../types'

const rate = (r: number | null) => (r === null ? '—' : `${r.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} %`)

function Summary({ p }: { p: LoanPreview }) {
  const first = p.installments[0]
  const last = p.installments[p.installments.length - 1]
  const facts: [string, string][] = [
    ['Prêt', [p.label, p.reference && `n° ${p.reference}`].filter(Boolean).join(' — ') || '—'],
    ['Banque', p.lender ?? '—'],
    ['Montant emprunté', p.principal === null ? '—' : eur(p.principal)],
    ['Durée', p.durationMonths ? `${p.durationMonths} mois` : '—'],
    ['Échéances lues', first ? `${p.installments.length}, du ${fmtDate(first.date)} au ${fmtDate(last.date)}` : 'aucune'],
    ['Phases', p.phases.map(ph => `${ph.label} (${ph.months ?? '?'} mois, ${rate(ph.rate)})`).join(' · ') || '—'],
  ]
  return (
    <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm mb-3">
      {facts.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-slate-500">{k}</dt>
          <dd className="text-slate-900">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function Checks({ p }: { p: LoanPreview }) {
  if (!p.checks.length) {
    return (
      <p className="flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 rounded-lg px-3 py-2 mb-3">
        <CircleCheck size={16} />Tableau vérifié : rangs, capital restant dû, totaux des intérêts de chaque période et capital remboursé concordent.
      </p>
    )
  }
  return (
    <ul className="mb-3 space-y-1">
      {p.checks.map(c => (
        <li key={c.message} className={`flex items-start gap-2 text-sm rounded-lg px-3 py-2 ${c.level === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>
          <AlertCircle size={16} className="mt-0.5 shrink-0" />{c.message}
        </li>
      ))}
    </ul>
  )
}

/**
 * Import d'un tableau d'amortissement PDF : lecture et contrôles (aperçu), puis enregistrement.
 * Avec `replace`, le PDF devient le nouveau tableau d'un prêt existant (révision, remboursement anticipé).
 */
export function LoanImportModal({ replace, defaults = {}, onClose }: { replace?: Loan; defaults?: { propertyId?: string }; onClose: () => void }) {
  const { data: properties = [] } = useProperties()
  const previewM = useLoanPreview()
  const importM = useImportLoan()
  const { error, run } = useActionError()
  const [propertyId, setPropertyId] = useState(replace?.propertyId ?? defaults.propertyId ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [label, setLabel] = useState(replace?.label ?? '')
  const preview = previewM.data

  const choose = async (f: File | null) => {
    setFile(f)
    previewM.reset()
    if (f) await run(() => previewM.mutateAsync(f).then(p => { if (!replace && !label) setLabel(p.label ?? '') }))
  }
  const save = async () => {
    if (!file) return
    const ok = await run(() => importM.mutateAsync({ propertyId, file, label: label.trim() || undefined, replace: replace?.id }))
    if (ok) onClose()
  }
  const blocked = !preview || preview.checks.some(c => c.level === 'error')

  return (
    <Modal wide title={replace ? `Nouveau tableau — ${replace.label}` : 'Importer un tableau d’amortissement'} onClose={onClose}>
      <ErrorAlert message={error} />
      {!replace && (
        <Field label="Bien financé">
          <select className={inputCls} value={propertyId} onChange={e => setPropertyId(e.target.value)}>
            <option value="">Choisir un bien…</option>
            {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
      )}
      <Field label="Tableau d’amortissement (PDF de la banque)">
        <input type="file" accept=".pdf,application/pdf" className={inputCls} onChange={e => choose(e.target.files?.[0] ?? null)} />
      </Field>
      {replace && <p className="-mt-2 mb-3.5 text-xs text-slate-500">Les échéances du prêt seront remplacées par celles de ce tableau ; l’ancien PDF reste dans les documents du bien.</p>}
      {previewM.isPending && <p className="text-sm text-slate-400 mb-3">Lecture du tableau…</p>}
      {preview && (
        <>
          <Summary p={preview} />
          <Checks p={preview} />
          {preview.years.length > 0 && <div className="mb-4"><LoanYearsTable years={preview.years} highlight={new Date().getFullYear()} /></div>}
          <Field label="Nom du prêt">
            <input className={inputCls} value={label} maxLength={160} placeholder={preview.label ?? 'Prêt'} onChange={e => setLabel(e.target.value)} />
          </Field>
        </>
      )}
      <div className="flex justify-end">
        <Button onClick={save} disabled={!propertyId || !file || blocked || importM.isPending}>
          {importM.isPending ? 'Enregistrement…' : 'Enregistrer le prêt'}
        </Button>
      </div>
    </Modal>
  )
}
