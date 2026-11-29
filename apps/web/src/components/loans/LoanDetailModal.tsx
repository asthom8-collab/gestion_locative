import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { ErrorAlert } from '../ui/ErrorAlert'
import { Field, inputCls } from '../ui/Field'
import { FileText, FileUp, Trash2 } from '../icons'
import { useDeleteLoan, useLoan, useUpdateLoan } from '../../hooks/useLoans'
import { useActionError } from '../../hooks/useActionError'
import { eur, fmtDate } from '../../lib/format'
import { LoanYearsTable } from './LoanYearsTable'
import { LoanImportModal } from './LoanImportModal'

/** Fiche d'un prêt : caractéristiques, cumul par année avec la part déductible, tableau PDF, nouveau tableau, suppression. */
export function LoanDetailModal({ id, year, onClose }: { id: string; year?: number; onClose: () => void }) {
  const { data: loan } = useLoan(id)
  const updateM = useUpdateLoan()
  const deleteM = useDeleteLoan()
  const { error, run } = useActionError()
  const [edit, setEdit] = useState<{ label: string; lender: string; notes: string } | null>(null)
  const [replacing, setReplacing] = useState(false)

  if (!loan) return <Modal wide title="Prêt" onClose={onClose}><p className="text-sm text-slate-400">Chargement…</p></Modal>

  const save = async () => {
    if (!edit) return
    const ok = await run(() => updateM.mutateAsync({ id, data: { label: edit.label.trim(), lender: edit.lender, notes: edit.notes } }))
    if (ok) setEdit(null)
  }
  const remove = async () => {
    if (!confirm(`Supprimer le prêt « ${loan.label} » et ses échéances ?${loan.documents.length ? ' Le tableau PDF reste dans les documents du bien.' : ''}`)) return
    if (await run(() => deleteM.mutateAsync(id))) onClose()
  }
  const facts: [string, string][] = [
    ['Bien', loan.property.name],
    ['Banque', [loan.lender, loan.reference && `n° ${loan.reference}`].filter(Boolean).join(' — ') || '—'],
    ['Montant emprunté', eur(loan.principal)],
    ['Taux', loan.rate === null ? '—' : `${loan.rate.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} %`],
    ['Échéances', loan.firstDate ? `${loan.count}, du ${fmtDate(loan.firstDate)} au ${fmtDate(loan.lastDate)}` : 'aucune'],
    ['Intérêts sur toute la durée', eur(loan.totalInterest)],
    ['Origine', loan.source === 'PDF' ? 'Tableau d’amortissement importé' : 'Saisie manuelle (échéances calculées)'],
  ]

  return (
    <>
      <Modal wide title={loan.label} onClose={onClose}>
        <ErrorAlert message={error} />
        {edit ? (
          <div className="mb-4">
            <div className="grid grid-cols-2 gap-x-3">
              <Field label="Nom du prêt"><input className={inputCls} value={edit.label} maxLength={160} onChange={e => setEdit({ ...edit, label: e.target.value })} /></Field>
              <Field label="Banque"><input className={inputCls} value={edit.lender} maxLength={160} onChange={e => setEdit({ ...edit, lender: e.target.value })} /></Field>
            </div>
            <Field label="Notes"><textarea className={inputCls} rows={2} value={edit.notes} maxLength={4000} onChange={e => setEdit({ ...edit, notes: e.target.value })} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEdit(null)}>Annuler</Button>
              <Button onClick={save} disabled={!edit.label.trim() || updateM.isPending}>Enregistrer</Button>
            </div>
          </div>
        ) : (
          <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm mb-4">
            {facts.map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd className="text-slate-900">{v}</dd></div>
            ))}
            {loan.notes && <div className="contents"><dt className="text-slate-500">Notes</dt><dd className="text-slate-900 whitespace-pre-line">{loan.notes}</dd></div>}
          </dl>
        )}

        {loan.years && loan.years.length > 0 && <LoanYearsTable years={loan.years} highlight={year} />}
        <p className="text-xs text-slate-400 mt-2 mb-4">
          Chaque échéance compte l’année de sa date. Votre part suit votre quote-part dans le bien à la date de l’échéance ;
          intérêts, assurance et frais ne se déduisent qu’au réel.
        </p>

        {loan.documents.length > 0 && (
          <ul className="mb-4 space-y-1">
            {loan.documents.map(d => (
              <li key={d.id}>
                <a href={`/api/documents/${d.id}/file`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-indigo-600 hover:underline">
                  <FileText size={14} />{d.label}
                </a>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="danger" onClick={remove} disabled={deleteM.isPending}><Trash2 size={16} />Supprimer</Button>
          <div className="flex flex-wrap gap-2">
            {!edit && <Button variant="ghost" onClick={() => setEdit({ label: loan.label, lender: loan.lender ?? '', notes: loan.notes ?? '' })}>Modifier</Button>}
            <Button variant="ghost" onClick={() => setReplacing(true)}><FileUp size={16} />Nouveau tableau</Button>
          </div>
        </div>
      </Modal>
      {replacing && <LoanImportModal replace={loan} onClose={() => setReplacing(false)} />}
    </>
  )
}
