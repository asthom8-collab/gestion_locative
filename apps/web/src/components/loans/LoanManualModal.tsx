import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { ErrorAlert } from '../ui/ErrorAlert'
import { Field, inputCls } from '../ui/Field'
import { useProperties } from '../../hooks/useProperties'
import { useCreateLoan } from '../../hooks/useLoans'
import { useActionError } from '../../hooks/useActionError'
import { eur } from '../../lib/format'

type Form = { propertyId: string; label: string; lender: string; principal: string; rate: string; durationMonths: string; firstDate: string; monthlyInsurance: string }

/** Échéance mensuelle hors assurance d'un prêt amortissable à taux fixe (même calcul que l'API). */
export function monthlyPayment(principal: number, ratePct: number, months: number) {
  const r = ratePct / 100 / 12
  return r === 0 ? principal / months : (principal * r) / (1 - Math.pow(1 + r, -months))
}

/** Saisie d'un prêt sans tableau importé : l'échéancier est calculé (taux fixe, échéances constantes). */
export function LoanManualModal({ defaults = {}, onClose }: { defaults?: { propertyId?: string }; onClose: () => void }) {
  const { data: properties = [] } = useProperties()
  const createM = useCreateLoan()
  const { error, run } = useActionError()
  const [form, setForm] = useState<Form>({
    propertyId: defaults.propertyId ?? '', label: '', lender: '', principal: '', rate: '', durationMonths: '', firstDate: '', monthlyInsurance: '',
  })
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }))
  const principal = Number(form.principal)
  const rate = Number(form.rate)
  const months = Number(form.durationMonths)
  const valid = form.propertyId && form.label.trim() && principal > 0 && form.rate !== '' && rate >= 0 && Number.isInteger(months) && months > 0 && form.firstDate

  const submit = async () => {
    const ok = await run(() => createM.mutateAsync({
      propertyId: form.propertyId, label: form.label.trim(), lender: form.lender.trim() || null, reference: null,
      principal, rate, durationMonths: months, firstDate: new Date(form.firstDate).toISOString(),
      monthlyInsurance: Number(form.monthlyInsurance || 0), notes: null,
    }))
    if (ok) onClose()
  }

  return (
    <Modal title="Saisir un prêt" onClose={onClose}>
      <ErrorAlert message={error} />
      <p className="text-xs text-slate-500 mb-3.5">
        À défaut de tableau d’amortissement en PDF : l’application calcule les échéances d’un prêt à taux fixe. Préférez l’import
        du tableau de la banque, plus juste (différé, préfinancement, révision du taux).
      </p>
      <Field label="Bien financé">
        <select className={inputCls} value={form.propertyId} onChange={e => set('propertyId', e.target.value)}>
          <option value="">Choisir un bien…</option>
          {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Nom du prêt">
          <input className={inputCls} value={form.label} maxLength={160} placeholder="Prêt immobilier" onChange={e => set('label', e.target.value)} />
        </Field>
        <Field label="Banque (facultatif)">
          <input className={inputCls} value={form.lender} maxLength={160} onChange={e => set('lender', e.target.value)} />
        </Field>
        <Field label="Montant emprunté (€)">
          <input type="number" inputMode="decimal" step="0.01" min="0" className={inputCls} value={form.principal} onChange={e => set('principal', e.target.value)} />
        </Field>
        <Field label="Taux nominal annuel (%)">
          <input type="number" inputMode="decimal" step="0.001" min="0" className={inputCls} value={form.rate} onChange={e => set('rate', e.target.value)} />
        </Field>
        <Field label="Durée (mois)">
          <input type="number" inputMode="numeric" step="1" min="1" className={inputCls} value={form.durationMonths} onChange={e => set('durationMonths', e.target.value)} />
        </Field>
        <Field label="1re échéance">
          <input type="date" className={inputCls} value={form.firstDate} onChange={e => set('firstDate', e.target.value)} />
        </Field>
      </div>
      <Field label="Assurance prélevée avec l’échéance (€ / mois, facultatif)">
        <input type="number" inputMode="decimal" step="0.01" min="0" className={inputCls} value={form.monthlyInsurance} onChange={e => set('monthlyInsurance', e.target.value)} />
      </Field>
      {valid && (
        <p className="text-sm text-slate-600 mb-3.5">
          Échéance calculée : <strong>{eur(monthlyPayment(principal, rate, months) + Number(form.monthlyInsurance || 0))}</strong> par mois
        </p>
      )}
      <div className="flex justify-end">
        <Button onClick={submit} disabled={!valid || createM.isPending}>{createM.isPending ? 'Enregistrement…' : 'Enregistrer'}</Button>
      </div>
    </Modal>
  )
}
