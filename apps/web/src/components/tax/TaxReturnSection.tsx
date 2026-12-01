import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '../ui/Card'
import { Field, inputCls } from '../ui/Field'
import { AlertCircle, ChevronRight, Download } from '../icons'
import { useTaxReturn, useTaxReturnPeople } from '../../hooks/useTax'
import { api } from '../../api/client'
import { eur, fmtDate, FISCAL_REGIMES } from '../../lib/format'
import type { TaxBox, TaxPinelItem, TaxPropertyReturn } from '../../types'

const REGIME = { MICRO: 'micro', REAL: 'réel' } as const
const TOTALS = ['215', '240', '263', 'CHG', 'BEF', 'RES']
/** Lignes toujours affichées, même à zéro (les autres lignes vides sont masquées, comme dans le PDF). */
const KEY_LINES = ['REC', '211', '215', '240', '250', '263', 'RES']
const pct = (n: number) => `${(Math.round(n * 10000) / 100).toLocaleString('fr-FR')} %`

function Boxes({ boxes }: { boxes: TaxBox[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {boxes.map((b, i) => (
        <li key={`${b.form}-${b.box}-${i}`} className="flex items-center gap-3 py-2.5">
          <span className="shrink-0 font-mono text-sm font-semibold bg-indigo-50 text-indigo-700 rounded-md px-2 py-1">{b.box === '?' ? 'à repérer' : b.box}</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-slate-900">{b.label}</p>
            <p className="text-xs text-slate-500">Déclaration {b.form}</p>
          </div>
          <span className="text-sm font-semibold tabular-nums">{eur(b.amount)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Colonne d'un bien : lignes de la 2044 (ou recettes du meublé), chaque ligne dépliable sur ce qui la compose. */
function PropertyColumn({ p, several }: { p: TaxPropertyReturn; several: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <Card className="p-5 mb-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
        <h4 className="font-semibold text-slate-900">{p.property.name}</h4>
        <p className="text-xs text-slate-500">
          {FISCAL_REGIMES[p.property.nature].label}{p.regime ? ` · ${REGIME[p.regime]}` : ''} · quote-part {pct(p.share)}
          {p.rented ? '' : ' · pas loué cette année'}
        </p>
      </div>
      <table className="w-full text-sm">
        <tbody>
          {p.lines.filter(l => l.amount !== 0 || KEY_LINES.includes(l.code)).map(l => {
            const total = TOTALS.includes(l.code)
            const expandable = l.items.length > 0
            return [
              <tr key={l.code} className={`border-t border-slate-100 ${total ? 'font-semibold' : ''} ${expandable ? 'cursor-pointer hover:bg-slate-50' : ''}`}
                onClick={() => expandable && setOpen(open === l.code ? null : l.code)}>
                <td className="py-1.5 pr-2 w-12 font-mono text-xs text-slate-500">{/^\d/.test(l.code) ? l.code : ''}</td>
                <td className="py-1.5 pr-2">
                  {l.label}
                  {expandable && <ChevronRight size={13} className={`inline ml-1 text-slate-400 transition-transform ${open === l.code ? 'rotate-90' : ''}`} />}
                  {l.note && <p className="text-xs text-amber-700 font-normal">{l.note}</p>}
                </td>
                <td className="py-1.5 text-right tabular-nums">{eur(l.amount)}</td>
              </tr>,
              open === l.code && l.items.map((i, k) => (
                <tr key={`${l.code}-${k}`} className="text-xs text-slate-500">
                  <td />
                  <td className="py-0.5 pl-3">{i.date ? `${fmtDate(i.date)} · ` : ''}{i.label}{i.share !== i.amount ? ` (sur ${eur(i.amount)})` : ''}</td>
                  <td className="py-0.5 text-right tabular-nums">{eur(i.share)}</td>
                </tr>
              )),
            ]
          })}
          {several && p.byMember.map(m => (
            <tr key={m.userId} className="text-xs text-slate-600">
              <td /><td className="py-1 pl-3">Part du déclarant {m.declarant}</td><td className="py-1 text-right tabular-nums">{eur(m.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-slate-400 mt-1">Les lignes à zéro ne sont pas affichées.</p>
    </Card>
  )
}

/** Réduction Pinel de l'année pour un bien : période, base, taux, montant à déclarer. */
function PinelItem({ i }: { i: TaxPinelItem }) {
  const y = i.year
  return (
    <Card className="p-5 mb-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
        <h4 className="font-semibold text-slate-900">{i.property.name}</h4>
        <p className="text-xs text-slate-500">{y.phaseLabel}, {y.startYear} à {y.endYear} · année {y.rank} sur {y.years} · quote-part {pct(i.share)}</p>
      </div>
      <table className="w-full text-sm tabular-nums">
        <tbody>
          <tr className="border-t border-slate-100"><td className="py-1.5">Base (prix de revient plafonné, à hauteur de la part)</td><td className="text-right">{eur(y.base)}</td></tr>
          <tr className="border-t border-slate-100"><td className="py-1.5">Taux de la période : {y.rate.toLocaleString('fr-FR')} %, soit 1/{y.years} par an</td><td /></tr>
          <tr className="border-t border-slate-100 font-semibold"><td className="py-1.5">Réduction de l’année</td><td className="text-right">{eur(y.reduction)}</td></tr>
          <tr className="border-t border-slate-100"><td className="py-1.5">{y.rank === 1 ? 'À déclarer : le montant de l’investissement' : 'À déclarer : la fraction de réduction'} {y.box ? `(case ${y.box})` : ''}</td><td className="text-right">{eur(y.boxAmount)}</td></tr>
        </tbody>
      </table>
      {y.notes.map(n => <p key={n} className="text-xs text-amber-700 mt-1">{n}</p>)}
    </Card>
  )
}

/** Déclaration d'une année : cases à reporter, points à vérifier, colonne de chaque bien, récapitulatif PDF. */
export function TaxReturnSection() {
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear - 1)
  const [forUser, setForUser] = useState('')
  const { data: people } = useTaxReturnPeople()
  const { data: r, isLoading, error } = useTaxReturn(year, forUser || undefined)
  const years = Array.from({ length: thisYear - 2018 }, (_, i) => thisYear - i)
  const several = (r?.members.length ?? 0) > 1
  const empty = r && !r.land.properties.length && !r.furnished.properties.length && !r.pinel.items.length

  return (
    <section className="mb-6">
      <h2 className="text-lg font-semibold tracking-tight mb-1">Déclaration des revenus</h2>
      <p className="text-sm text-slate-600 mb-3">
        Les montants à reporter, à hauteur de vos parts : loyers encaissés, dépenses, travaux et intérêts de l’année, chacun à sa date.
        Une aide à vérifier, pas un formulaire officiel.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-3 items-end">
        <Field label="Revenus de">
          <select className={inputCls} value={year} onChange={e => setYear(Number(e.target.value))}>
            {years.map(y => <option key={y} value={y}>{y}{y === thisYear - 1 ? ` (déclarés en ${thisYear})` : ''}</option>)}
          </select>
        </Field>
        <Field label="Pour">
          <select className={inputCls} value={forUser} onChange={e => setForUser(e.target.value)}>
            <option value="">{people && people.household.length > 1 ? 'Notre foyer' : 'Mon foyer'}</option>
            {people?.coOwners.map(c => <option key={c.id} value={c.id}>{c.name} (copropriétaire)</option>)}
          </select>
        </Field>
        <a href={api.tax.taxReturnPdfUrl(year, forUser || undefined)} target="_blank" rel="noreferrer"
          className="mb-3.5 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 text-white text-sm font-medium px-4 py-2.5 hover:bg-indigo-700">
          <Download size={16} />Récapitulatif PDF
        </a>
      </div>

      {isLoading && <p className="text-sm text-slate-400">Calcul…</p>}
      {error && <p className="text-sm text-rose-600">{error.message}</p>}
      {r && (
        <>
          {r.scope === 'CO_OWNER' ? (
            <Card className="p-5 mb-4 text-sm text-slate-600">
              Chiffres de <strong>{r.members[0].name}</strong> sur les biens que vous détenez ensemble, à sa quote-part. Son régime
              n’est pas connu ici : au micro-foncier, la ligne 211 va en case 4BE ; au réel, chaque colonne se reporte sur sa 2044 ;
              en meublé au micro-BIC, les recettes vont en case 5NI. Transmettez-lui le récapitulatif PDF.
            </Card>
          ) : (
            <Card className="p-5 mb-4">
              <h3 className="font-semibold tracking-tight mb-1">Cases à remplir</h3>
              <p className="text-xs text-slate-500 mb-2">
                {r.members.map(m => `${m.name} (déclarant ${m.declarant})`).join(', ')} · revenus fonciers {r.regimes.land ? REGIME[r.regimes.land] : '—'},
                meublé {r.regimes.furnished ? REGIME[r.regimes.furnished] : '—'}
              </p>
              {r.boxes.length ? <Boxes boxes={r.boxes} /> : <p className="text-sm text-slate-500">Aucune case cette année.</p>}
            </Card>
          )}

          {r.warnings.length > 0 && (
            <div className="mb-4 space-y-2">
              {r.warnings.map(w => (
                <div key={w} className="flex gap-2 items-start text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />{w}
                </div>
              ))}
            </div>
          )}

          {empty && <p className="text-sm text-slate-500 mb-4">Aucun loyer, dépense ni échéance d’emprunt en {year}.</p>}
          {r.land.properties.length > 0 && (
            <>
              <h3 className="font-semibold tracking-tight mb-2">Revenus fonciers : une colonne de la 2044 par bien</h3>
              {r.land.properties.map(p => <PropertyColumn key={p.property.id} p={p} several={several} />)}
              {r.scope === 'HOUSEHOLD' && r.regimes.land === 'REAL' && (
                <Card className="p-5 mb-3">
                  <table className="w-full text-sm tabular-nums">
                    <tbody>
                      <tr><td className="py-1">Total des recettes (case E)</td><td className="text-right">{eur(r.land.totals.receipts)}</td></tr>
                      <tr><td className="py-1">Total des frais et charges (case F)</td><td className="text-right">{eur(r.land.totals.charges)}</td></tr>
                      <tr><td className="py-1">Intérêts d’emprunt (case G)</td><td className="text-right">{eur(r.land.totals.interest)}</td></tr>
                      <tr className="font-semibold border-t border-slate-100"><td className="py-1">Résultat foncier (ligne 420)</td><td className="text-right">{eur(r.land.deficit?.result ?? r.land.totals.result)}</td></tr>
                    </tbody>
                  </table>
                </Card>
              )}
            </>
          )}
          {r.furnished.properties.length > 0 && (
            <>
              <h3 className="font-semibold tracking-tight mb-2 mt-4">Location meublée</h3>
              {r.regimes.furnished === 'REAL' && (
                <p className="text-sm text-slate-600 mb-2">
                  Au réel, amortissements et reports se suivent dans l’onglet <Link to="/lmnp" className="text-indigo-600 hover:underline">LMNP au réel</Link>,
                  avec le dossier PDF pour votre comptable.
                </p>
              )}
              {r.furnished.properties.map(p => <PropertyColumn key={p.property.id} p={p} several={several} />)}
            </>
          )}
          {r.pinel.items.length > 0 && (
            <>
              <h3 className="font-semibold tracking-tight mb-2 mt-4">Réduction d’impôt Pinel (2042-RICI)</h3>
              {r.pinel.items.map(i => <PinelItem key={i.property.id} i={i} />)}
            </>
          )}
          <p className="text-xs text-slate-400">
            Pour compléter : les <Link to="/rents" className="text-indigo-600 hover:underline">loyers encaissés</Link>, les{' '}
            <Link to="/expenses" className="text-indigo-600 hover:underline">dépenses</Link>, les{' '}
            <Link to="/interventions" className="text-indigo-600 hover:underline">interventions</Link> et les{' '}
            <Link to="/loans" className="text-indigo-600 hover:underline">emprunts</Link>.
          </p>
        </>
      )}
    </section>
  )
}
