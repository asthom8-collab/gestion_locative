import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { ErrorAlert } from '../ui/ErrorAlert'
import { Field, inputCls } from '../ui/Field'
import { useProperties } from '../../hooks/useProperties'
import { useCreateExpense, useUpdateExpense } from '../../hooks/useExpenses'
import { useActionError } from '../../hooks/useActionError'
import { EXPENSE_CATEGORIES } from '../../lib/expenses'
import type { Expense, ExpenseCategory, ExpenseInput } from '../../types'

type Form = { propertyId: string; category: ExpenseCategory; label: string; date: string; amount: string; nonDeductibleAmount: string; notes: string }

const today = () => new Date().toISOString().slice(0, 10)

function initial(e: Expense | undefined, defaults: { propertyId?: string }): Form {
  if (e) return {
    propertyId: e.propertyId, category: e.category, label: e.label, date: e.date.slice(0, 10), amount: String(e.amount),
    nonDeductibleAmount: e.nonDeductibleAmount ? String(e.nonDeductibleAmount) : '', notes: e.notes ?? '',
  }
  return { propertyId: defaults.propertyId ?? '', category: 'PROPERTY_TAX', label: '', date: today(), amount: '', nonDeductibleAmount: '', notes: '' }
}

/** Création ou modification d'une dépense du propriétaire. Le bien ne change plus une fois la dépense créée. */
export function ExpenseModal({ expense, defaults = {}, onClose }: { expense?: Expense; defaults?: { propertyId?: string }; onClose: () => void }) {
  const { data: properties = [] } = useProperties()
  const createM = useCreateExpense()
  const updateM = useUpdateExpense()
  const { error, run } = useActionError()
  const [form, setForm] = useState<Form>(() => initial(expense, defaults))
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }))
  const cat = EXPENSE_CATEGORIES[form.category]
  const pending = createM.isPending || updateM.isPending
  const amount = Number(form.amount)
  const nonDeductible = cat.nonDeductible ? Number(form.nonDeductibleAmount || 0) : 0

  const submit = async () => {
    const data: ExpenseInput = {
      propertyId: form.propertyId, category: form.category, label: form.label.trim() || cat.label, date: new Date(form.date).toISOString(),
      amount, nonDeductibleAmount: nonDeductible, notes: form.notes.trim() || null,
    }
    const ok = await run(() => {
      if (!expense) return createM.mutateAsync(data)
      const { propertyId: _p, ...rest } = data
      return updateM.mutateAsync({ id: expense.id, data: rest })
    })
    if (ok) onClose()
  }
  const tooMuch = nonDeductible > amount
  const valid = form.propertyId && form.date && form.amount !== '' && amount >= 0 && nonDeductible >= 0 && !tooMuch

  return (
    <Modal title={expense ? 'Modifier la dépense' : 'Nouvelle dépense'} onClose={onClose}>
      <ErrorAlert message={error} />
      <Field label="Bien">
        <select className={inputCls} value={form.propertyId} disabled={!!expense} onChange={e => set('propertyId', e.target.value)}>
          <option value="">Choisir un bien…</option>
          {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="Catégorie">
        <select className={inputCls} value={form.category} onChange={e => set('category', e.target.value as ExpenseCategory)}>
          {Object.entries(EXPENSE_CATEGORIES).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
        </select>
      </Field>
      <p className="-mt-2 mb-3.5 text-xs text-slate-500">{cat.hint}</p>
      <Field label="Intitulé (facultatif)">
        <input className={inputCls} value={form.label} maxLength={160} placeholder={cat.label} onChange={e => set('label', e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Date du paiement">
          <input type="date" className={inputCls} value={form.date} onChange={e => set('date', e.target.value)} />
        </Field>
        <Field label="Montant payé (€)">
          <input type="number" inputMode="decimal" step="0.01" min="0" className={inputCls} value={form.amount} onChange={e => set('amount', e.target.value)} />
        </Field>
      </div>
      {cat.nonDeductible && (
        <>
          <Field label="Dont part non déductible (€, facultatif)">
            <input type="number" inputMode="decimal" step="0.01" min="0" className={inputCls} value={form.nonDeductibleAmount}
              onChange={e => set('nonDeductibleAmount', e.target.value)} />
          </Field>
          <p className={`-mt-2 mb-3.5 text-xs ${tooMuch ? 'text-rose-600' : 'text-slate-500'}`}>
            {tooMuch ? 'La part non déductible dépasse le montant payé.' : cat.nonDeductible}
          </p>
        </>
      )}
      <Field label="Notes (facultatif)">
        <textarea className={inputCls} rows={2} value={form.notes} maxLength={4000} onChange={e => set('notes', e.target.value)} />
      </Field>
      <div className="flex justify-end">
        <Button onClick={submit} disabled={!valid || pending}>{pending ? 'Enregistrement…' : 'Enregistrer'}</Button>
      </div>
    </Modal>
  )
}
