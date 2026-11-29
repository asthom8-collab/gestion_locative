import { eur } from '../../lib/format'
import type { LoanYear } from '../../types'

type Row = Omit<LoanYear, 'share' | 'tax'> & Partial<Pick<LoanYear, 'share' | 'tax'>>

/** Cumul par année : intérêts, assurance et frais, capital remboursé, restant dû ; avec la part de l'utilisateur si connue. */
export function LoanYearsTable({ years, highlight }: { years: Row[]; highlight?: number }) {
  const withShare = years.some(y => y.share)
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-slate-500 text-right">
            <th className="text-left font-medium px-1 py-1.5">Année</th>
            <th className="font-medium px-1">Échéances</th>
            <th className="font-medium px-1">Intérêts</th>
            <th className="font-medium px-1">Assurance et frais</th>
            <th className="font-medium px-1">Capital remboursé</th>
            <th className="font-medium px-1">Restant dû au 31/12</th>
            {withShare && <th className="font-medium px-1">Votre part déductible</th>}
          </tr>
        </thead>
        <tbody>
          {years.map(y => (
            <tr key={y.year} className={`border-t border-slate-100 text-right ${y.year === highlight ? 'bg-indigo-50/60 font-medium' : ''}`}>
              <td className="text-left px-1 py-1.5">{y.year}</td>
              <td className="px-1">{y.count}</td>
              <td className="px-1">{eur(y.interest)}</td>
              <td className="px-1">{eur(y.insurance)}</td>
              <td className="px-1">{eur(y.principal)}</td>
              <td className="px-1">{eur(y.remaining)}</td>
              {withShare && (
                <td className="px-1" title={y.tax?.label}>
                  {y.tax?.deductible && y.share ? eur(y.share.interest + y.share.insurance) : <span className="text-slate-400">micro</span>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
