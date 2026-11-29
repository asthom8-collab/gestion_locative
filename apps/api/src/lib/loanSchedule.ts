import { DatedShare, ownsAt } from './ownership'
import { round2 } from './period'

export type Installment = {
  rank: number
  date: Date
  amount: number
  principal: number
  interest: number
  insurance: number
  remaining: number
  deferredInterest: number
}

/** Date du mois `offset` après `first`, au même jour (ramené au dernier jour du mois si besoin). */
function addMonths(first: Date, offset: number) {
  const y = first.getUTCFullYear()
  const m = first.getUTCMonth() + offset
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m, Math.min(first.getUTCDate(), last)))
}

/**
 * Échéancier d'un prêt amortissable classique (saisie manuelle, faute de tableau importé) : échéances mensuelles
 * constantes hors assurance, taux nominal annuel / 12, dernière échéance ajustée pour solder le capital.
 */
export function generateSchedule(p: { principal: number; ratePct: number; months: number; firstDate: Date; monthlyInsurance?: number }): Installment[] {
  const r = p.ratePct / 100 / 12
  const payment = r === 0 ? p.principal / p.months : (p.principal * r) / (1 - Math.pow(1 + r, -p.months))
  const insurance = round2(p.monthlyInsurance ?? 0)
  const rows: Installment[] = []
  let remaining = p.principal
  for (let i = 1; i <= p.months; i++) {
    const interest = round2(remaining * r)
    const principal = i === p.months ? round2(remaining) : round2(Math.min(remaining, payment - interest))
    remaining = round2(remaining - principal)
    rows.push({
      rank: i, date: addMonths(p.firstDate, i - 1), principal, interest, insurance,
      amount: round2(principal + interest + insurance), remaining, deferredInterest: 0,
    })
  }
  return rows
}

/** Quote-part d'un propriétaire à une date (0 s'il ne détient pas le bien ce jour-là). */
export function shareAt(ownerships: DatedShare[], userId: string, day: Date) {
  return ownerships.filter((o) => o.userId === userId && ownsAt(o, day)).reduce((s, o) => s + o.share, 0)
}

export type LoanYear = {
  year: number
  paid: number // montant prélevé
  principal: number
  interest: number
  insurance: number // assurance et accessoires
  remaining: number // capital restant dû au 31/12 (ou après la dernière échéance de l'année)
  count: number // nombre d'échéances
  // Part du propriétaire, échéance par échéance selon sa quote-part à la date de l'échéance
  share: { interest: number; insurance: number }
}

/** Cumul par année civile des échéances (comptées l'année de leur date). */
export function yearlySummary(rows: Installment[], ownerships: DatedShare[], userId: string): LoanYear[] {
  const years = new Map<number, LoanYear>()
  for (const r of [...rows].sort((a, b) => a.rank - b.rank)) {
    const year = r.date.getUTCFullYear()
    const y = years.get(year) ?? { year, paid: 0, principal: 0, interest: 0, insurance: 0, remaining: 0, count: 0, share: { interest: 0, insurance: 0 } }
    const share = shareAt(ownerships, userId, r.date)
    y.paid += r.amount
    y.principal += r.principal
    y.interest += r.interest
    y.insurance += r.insurance
    y.remaining = r.remaining
    y.count++
    y.share.interest += r.interest * share
    y.share.insurance += r.insurance * share
    years.set(year, y)
  }
  return [...years.values()].sort((a, b) => a.year - b.year).map((y) => ({
    ...y,
    paid: round2(y.paid), principal: round2(y.principal), interest: round2(y.interest), insurance: round2(y.insurance),
    share: { interest: round2(y.share.interest), insurance: round2(y.share.insurance) },
  }))
}
