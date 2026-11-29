import { useState } from 'react'
import { api } from '../../api/client'
import { useDeleteExpense } from '../../hooks/useExpenses'
import { useActionError } from '../../hooks/useActionError'
import { ErrorAlert } from '../ui/ErrorAlert'
import { Pencil, Trash2, Paperclip, Upload } from '../icons'
import { UploadDocumentModal } from '../documents/UploadDocumentModal'
import { DOCUMENT_CATEGORIES } from '../../lib/documents'
import { EXPENSE_CATEGORIES } from '../../lib/expenses'
import { TAX_STYLE } from '../../lib/interventions'
import { eur, fmtDate } from '../../lib/format'
import { ExpenseModal } from './ExpenseModal'
import type { Expense } from '../../types'

function Row({ e, showProperty, onEdit }: { e: Expense; showProperty: boolean; onEdit: () => void }) {
  const deleteM = useDeleteExpense()
  const { error, run, clear } = useActionError()
  const [uploading, setUploading] = useState(false)
  const remove = () => {
    const docs = e.documents.length ? ` Ses ${e.documents.length} justificatif(s) restent dans les documents du bien.` : ''
    if (confirm(`Supprimer la dépense « ${e.label} » ?${docs}`)) run(() => deleteM.mutateAsync(e.id))
  }
  return (
    <li className="py-3">
      <ErrorAlert message={error} onClose={clear} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-medium text-slate-900">{e.label}</div>
          <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-x-1.5 gap-y-0.5 flex-wrap">
            <span>{fmtDate(e.date)}</span><span>·</span><span>{EXPENSE_CATEGORIES[e.category].label}</span>
            {showProperty && <><span>·</span><span>{e.property.name}</span></>}
            {e.nonDeductibleAmount > 0 && <><span>·</span><span>dont {eur(e.nonDeductibleAmount)} non déductible</span></>}
          </div>
          <div className="mt-1.5">
            <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${TAX_STYLE[e.tax.code]}`}>
              {e.tax.label}{e.tax.amount > 0 && e.tax.amount !== e.amount ? ` : ${eur(e.tax.amount)}` : ''}
            </span>
          </div>
          {e.notes && <p className="text-xs text-slate-500 mt-1 whitespace-pre-line">{e.notes}</p>}
          <div className="mt-1.5 flex items-center gap-x-3 gap-y-1 flex-wrap text-xs">
            {e.documents.map(d => (
              <a key={d.id} href={api.documents.fileUrl(d.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline">
                <Paperclip size={11} />{d.label}<span className="text-slate-400">({DOCUMENT_CATEGORIES[d.category].toLowerCase()})</span>
              </a>
            ))}
            <button type="button" onClick={() => setUploading(true)} className="inline-flex items-center gap-1 text-slate-500 hover:text-indigo-600">
              <Upload size={11} />Joindre un justificatif<span className="sr-only"> à {e.label}</span>
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className="font-medium mr-1">{eur(e.amount)}</span>
          <button aria-label={`Modifier ${e.label}`} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400" onClick={onEdit}><Pencil size={14} /></button>
          <button aria-label={`Supprimer ${e.label}`} className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600" disabled={deleteM.isPending} onClick={remove}><Trash2 size={14} /></button>
        </div>
      </div>
      {uploading && <UploadDocumentModal target={{ expenseId: e.id }} title={e.label} initialCategory={EXPENSE_CATEGORIES[e.category].doc} onClose={() => setUploading(false)} />}
    </li>
  )
}

/** Liste des dépenses, avec modification, suppression et ajout de justificatifs. */
export function ExpenseList({ items, showProperty = true }: { items: Expense[]; showProperty?: boolean }) {
  const [editing, setEditing] = useState<Expense | null>(null)
  return (
    <>
      <ul className="divide-y divide-slate-100">
        {items.map(e => <Row key={e.id} e={e} showProperty={showProperty} onEdit={() => setEditing(e)} />)}
      </ul>
      {editing && <ExpenseModal expense={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
