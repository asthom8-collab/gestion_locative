import { Link } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { ChevronRight } from '../components/icons'
import { NATURES, TAX_STYLE } from '../lib/interventions'
import { EXPENSE_CATEGORIES } from '../lib/expenses'
import { useTaxParameters } from '../hooks/useTax'
import { eur } from '../lib/format'
import type { ExpenseCategory, InterventionNature, InterventionTax, MicroThreshold } from '../types'

/** Date de la dernière relecture des règles par rapport aux sources officielles. */
export const RULES_CHECKED_ON = '30 novembre 2026'

type Cell = { code: InterventionTax['code']; text: string }
const ok = (text: string): Cell => ({ code: 'DEDUCTIBLE', text })
const no = (text: string): Cell => ({ code: 'NOT_DEDUCTIBLE', text })
const amort = (text: string): Cell => ({ code: 'DEPRECIABLE', text })
const none = (text: string): Cell => ({ code: 'NONE', text })

/** Traitement selon le régime et la nature des travaux (même logique que l'API : lib/interventionTax.ts, lib/taxRegime.ts). */
const MATRIX: { regime: string; detail: string; cells: Record<InterventionNature, Cell> }[] = [
  { regime: 'Location nue au réel, Pinel', detail: 'Revenus fonciers, déclaration 2044', cells: {
    MAINTENANCE: ok('Déductible'), IMPROVEMENT: ok('Déductible'), CONSTRUCTION: no('Non déductible') } },
  { regime: 'Location nue : local commercial', detail: 'Revenus fonciers', cells: {
    MAINTENANCE: ok('Déductible'), IMPROVEMENT: no('Non déductible*'), CONSTRUCTION: no('Non déductible') } },
  { regime: 'Meublé (LMNP) au réel', detail: 'BIC, liasse 2031 / 2033', cells: {
    MAINTENANCE: ok('En charges'), IMPROVEMENT: amort('À amortir'), CONSTRUCTION: amort('À amortir') } },
  { regime: 'Micro-foncier, micro-BIC', detail: 'Abattement forfaitaire', cells: {
    MAINTENANCE: none('Rien à déduire'), IMPROVEMENT: none('Rien à déduire'), CONSTRUCTION: none('Rien à déduire') } },
]

const ORDER: InterventionNature[] = ['MAINTENANCE', 'IMPROVEMENT', 'CONSTRUCTION']

const SPECIAL = [
  { title: 'Intervention prévue', text: 'Elle ne compte qu’une fois faite, l’année de son paiement.' },
  { title: 'Payée par le locataire', text: 'Rien à déclarer pour le propriétaire (menu entretien et réparations locatives, décret n° 87-712).' },
  { title: 'Payée par l’assurance', text: 'Rien à déclarer si l’assurance rembourse tout. Au réel, la règle exacte est : dépense déduite et indemnité déclarée en recette, ce qui revient au même.' },
  { title: 'Faite soi-même', text: 'Seuls les matériaux achetés comptent, sur facture. La main-d’œuvre du propriétaire n’est jamais déductible : le coût saisi est celui des matériaux.' },
]

/** Simplifications de l'application à reprendre (étape Impôts). */
const LIMITS = [
  'Déclaration : les déficits fonciers des années passées (case 4BD), les subventions et indemnités (ligne 213), les charges non récupérées au départ d’un locataire (ligne 225) et la rénovation énergétique (ligne 224 bis, plafond de 21 400 €) ne sont pas suivis : à ajouter à la main.',
  'Pinel : métropole seulement (taux de l’outre-mer non gérés) ; cases de la 2042-RICI relues pour les revenus 2025 seulement (engagement initial ; prorogations : case à repérer) ; plafond de 300 000 € appliqué bien par bien (deux biens acquis la même année : à vérifier) ; plafonnement global de 10 000 € non calculé.',
  'Paiement partiel d’un loyer : la part du loyer (ligne 211) est comptée au prorata loyer / charges du montant reçu.',
  'Meublé : le type (longue durée, tourisme classé ou non) n’est pas encore saisi ; les seuils de la longue durée sont supposés.',
  'Copropriété : la ligne 230 reprend la part non déductible saisie sur les charges de l’année précédente ; le montant exact est celui de l’arrêté des comptes du syndic.',
  '* Local commercial : les améliorations contre l’amiante ou pour l’accueil des personnes handicapées restent déductibles ; cette exception n’est pas gérée.',
  'LMNP au réel : un petit équipement (moins de 600 € HT) peut en général passer directement en charges ; l’application le classe à amortir.',
  'LMNP au réel : déficits et amortissements différés suivis bien par bien (le comptable peut regrouper les meublés dans une seule liasse) ; frais d’acquisition répartis avec le prix (option de déduction immédiate non proposée) ; bilan (2033-A) non préparé ; statut de loueur professionnel (LMP) signalé, pas déterminé.',
  'Remboursement partiel par l’assurance : non géré (choisir « payée par le propriétaire » et noter l’indemnité).',
  'Parking loué seul : traité comme un logement (amélioration déductible), à vérifier.',
  'Montants saisis TTC : juste pour un bailleur qui ne récupère pas la TVA.',
]

const PAID_EXPENSES: ExpenseCategory[] = ['PROPERTY_TAX', 'INSURANCE', 'MANAGEMENT_FEES', 'CONDO_FEES', 'BORROWER_INSURANCE', 'OTHER']

const pct = (n: number) => `${Math.round(n * 100)} %`
const micro = (t: MicroThreshold) => `${eur(t.ceiling).replace(/,00\s?€/, ' €')}, abattement ${pct(t.allowance)}`

/** Déclaration : d'où vient chaque ligne (même logique que l'API : lib/taxReturn.ts). */
const RETURN_LINES: [string, string][] = [
  ['211', 'Loyers encaissés dans l’année (date du paiement), hors provisions sur charges.'],
  ['221', 'Dépenses « Frais de gestion » (et « Autre », à vérifier).'],
  ['222', 'Forfait de 20 € par bien loué dans l’année.'],
  ['223', 'Dépenses « Assurance du bien » (PNO, loyers impayés).'],
  ['224', 'Interventions faites et payées par le propriétaire, déductibles (entretien, réparation, amélioration).'],
  ['227', 'Taxe foncière, moins la part non déductible (taxe d’ordures ménagères).'],
  ['229', 'Charges de copropriété payées dans l’année, en entier.'],
  ['230', 'Part non déductible des charges de copropriété de l’année précédente.'],
  ['250', 'Intérêts, assurance et frais des échéances d’emprunt de l’année, plus l’assurance emprunteur souscrite à part.'],
  ['4BA / 4BB / 4BC', 'Résultat de toutes les colonnes : bénéfice en 4BA ; déficit en 4BC dans la limite du plafond, la part due aux intérêts et l’excédent en 4BB.'],
  ['4BE', 'Micro-foncier : loyers bruts (ligne 211) de tous les biens en location nue.'],
  ['5NI / 5OI', 'Micro-BIC : recettes des meublés, charges comprises, par déclarant selon sa quote-part.'],
  ['5NA / 5OA', 'Meublé au réel : bénéfice estimé de chaque déclarant (onglet LMNP), à reprendre de la liasse établie par le comptable.'],
  ['5NY / 5OY', 'Meublé au réel : déficit de chaque déclarant, imputable sur les seules locations meublées des 10 années suivantes.'],
  ['5GA à 5GJ', 'Déficits de location meublée des 10 années précédentes non encore déduits (5GA : N-10 … 5GJ : N-1).'],
  ['2042-RICI', 'Pinel : la 1re année d’une période, le montant de l’investissement ; ensuite, la fraction de réduction de l’année (bloc « Réduction Pinel »).'],
]

/** Réduction Pinel : taux de l'engagement initial et des prorogations triennales (métropole). */
const PINEL_RATES: [string, string, string][] = [
  ['Acquisition jusqu’en 2022, ou Pinel +', '12 % (puis + 6 %, + 3 %)', '18 % (puis + 3 %)'],
  ['Acquisition en 2023', '10,5 % (puis + 4,5 %, + 2,5 %)', '15 % (puis + 2,5 %)'],
  ['Acquisition en 2024', '9 % (puis + 3 %, + 2 %)', '12 % (puis + 2 %)'],
]

const SOURCES = [
  { label: 'Notice de la déclaration 2044 (revenus 2025)', href: 'https://www.impots.gouv.fr/sites/default/files/formulaires/2044/2026/2044_5487.pdf' },
  { label: 'Brochure pratique 2026 : déclaration 2042-C-PRO (cases 5NG à 5NI des meublés)', href: 'https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/2042-CPRO.pdf' },
  { label: 'BOFiP, BOI-RFPI-BASE-20-80 : intérêts d’emprunt, dont ceux payés pendant la construction (§ 280)', href: 'https://bofip.impots.gouv.fr/doctrine/BOI-RFPI-BASE-20-80' },
  { label: 'Formulaire 2042-RICI 2026 (revenus 2025) : cases Pinel', href: 'https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/2042-RICI.pdf' },
  { label: 'Service-public : réduction d’impôt Pinel (taux, plafonds ; vérifié le 11 mars 2026)', href: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F31151' },
  { label: 'Formulaire 2042-C-PRO 2026 : meublés au réel (5NA, 5NY, déficits antérieurs 5GA à 5GJ)', href: 'https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/2042-CPRO.pdf' },
  { label: 'Code général des impôts, article 39 C : amortissements des biens donnés en location (part réputée différée)' },
  { label: 'Code général des impôts, article 156 I 1° ter : déficits des locations meublées non professionnelles' },
  { label: 'DGFiP : FAQ location meublée non professionnelle (seuils micro-BIC, déficits, plus-value 2025)', href: 'https://www.impots.gouv.fr/sites/default/files/media/1_metier/5_international/actualite/faq-lmnp-03_2026.pdf' },
  { label: 'BOFiP, BOI-RFPI-BASE-20-30-30 : travaux réalisés par le propriétaire lui-même', href: 'https://bofip.impots.gouv.fr/doctrine/BOI-RFPI-BASE-20-30-30' },
  { label: 'Code général des impôts, article 31 : charges déductibles des revenus fonciers (dont I-1° b et b bis)' },
  { label: 'Décret n° 87-712 du 26 août 1987 : réparations locatives à la charge du locataire' },
]

/** Référentiel : régime du foyer, classement des travaux et des dépenses, seuils par année. */
export function TaxRules() {
  const { data: parameters = [] } = useTaxParameters()
  return (
    <div>
      <PageHeader title="Règles fiscales" subtitle="Comment l’application classe travaux et dépenses et calcule ce qui compte aux impôts" />

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-1">Le régime : micro ou réel, choisi par foyer</h3>
        <p className="text-sm text-slate-600">
          Le bien porte sa nature (location nue, Pinel, meublé). Le choix micro ou réel, lui, vaut pour tout le foyer fiscal et
          pour l’année : micro-foncier ou réel pour l’ensemble des revenus fonciers, micro-BIC ou réel pour l’ensemble des meublés.
          Le Pinel impose le réel aux revenus fonciers du foyer. L’option pour le réel foncier engage pour 3 ans. Le choix se
          saisit sur la page <Link to="/taxes" className="text-indigo-600 hover:underline">Impôts</Link> ; chaque copropriétaire
          déclare sa part selon le régime de son foyer, au prorata des jours de détention.
        </p>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-1">1. Le type ne décide rien, la nature fiscale décide tout</h3>
        <p className="text-sm text-slate-600 mb-3">
          Le type (plomberie, peinture…) sert à classer et filtrer. Un même type peut relever des trois natures : réparer la chaudière
          (entretien), installer un chauffage central (amélioration), chauffer une extension (agrandissement). La nature se choisit
          donc à chaque intervention ; « Entretien ou réparation » est proposée par défaut.
        </p>
        <dl className="divide-y divide-slate-100">
          {ORDER.map(n => (
            <div key={n} className="py-2.5 sm:grid sm:grid-cols-[14rem_1fr] sm:gap-4">
              <dt className="text-sm font-medium text-slate-900">{NATURES[n].label}</dt>
              <dd className="text-sm text-slate-600">{NATURES[n].hint}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-3">2. Traitement selon le régime du bien</h3>
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-sm min-w-[36rem]">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="font-medium pb-2 pr-3">Régime</th>
                {ORDER.map(n => <th key={n} className="font-medium pb-2 px-2">{NATURES[n].label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {MATRIX.map(row => (
                <tr key={row.regime}>
                  <td className="py-2.5 pr-3"><div className="font-medium text-slate-900">{row.regime}</div><div className="text-xs text-slate-400">{row.detail}</div></td>
                  {ORDER.map(n => (
                    <td key={n} className="py-2.5 px-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${TAX_STYLE[row.cells[n].code]}`}>{row.cells[n].text}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-1">3. Dépenses du propriétaire (hors travaux)</h3>
        <p className="text-sm text-slate-600 mb-3">
          Elles comptent l’année de leur paiement. Au réel, elles sont déductibles des revenus fonciers, sauf la part non
          déductible saisie ; en meublé au réel, elles passent en charges en entier, car les charges refacturées au locataire
          sont comptées dans les recettes. Au micro, rien n’est déduit.
        </p>
        <dl className="divide-y divide-slate-100">
          {PAID_EXPENSES.map(c => (
            <div key={c} className="py-2.5 sm:grid sm:grid-cols-[14rem_1fr] sm:gap-4">
              <dt className="text-sm font-medium text-slate-900">{EXPENSE_CATEGORIES[c].label}</dt>
              <dd className="text-sm text-slate-600">{EXPENSE_CATEGORIES[c].hint}{EXPENSE_CATEGORIES[c].nonDeductible ? ` Non déductible : ${EXPENSE_CATEGORIES[c].nonDeductible}` : ''}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-1">4. Cas particuliers des travaux, appliqués avant le régime</h3>
        <dl className="divide-y divide-slate-100">
          {SPECIAL.map(s => (
            <div key={s.title} className="py-2.5 sm:grid sm:grid-cols-[14rem_1fr] sm:gap-4">
              <dt className="text-sm font-medium text-slate-900">{s.title}</dt>
              <dd className="text-sm text-slate-600">{s.text}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-3">5. Seuils et taux par année de revenus</h3>
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-sm min-w-[40rem]">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="font-medium pb-2 pr-3">Revenus</th><th className="font-medium pb-2 px-2">Micro-foncier</th>
                <th className="font-medium pb-2 px-2">Micro-BIC longue durée</th><th className="font-medium pb-2 px-2">Tourisme classé</th>
                <th className="font-medium pb-2 px-2">Tourisme non classé</th><th className="font-medium pb-2 px-2">Déficit foncier imputable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {parameters.map(p => (
                <tr key={p.year}>
                  <td className="py-2.5 pr-3 font-medium">{p.year}{!p.confirmed && <div className="text-xs font-normal text-amber-600">à confirmer</div>}</td>
                  <td className="py-2.5 px-2">{micro(p.microFoncier)}</td>
                  <td className="py-2.5 px-2">{micro(p.microBicLongTerm)}</td>
                  <td className="py-2.5 px-2">{micro(p.microBicTourismRated)}</td>
                  <td className="py-2.5 px-2">{micro(p.microBicTourismUnrated)}</td>
                  <td className="py-2.5 px-2">{eur(p.landDeficitCap)}{p.landDeficitCapEnergy ? ` (${eur(p.landDeficitCapEnergy)} rénovation énergétique)` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-400 mt-2">Seuils de recettes annuelles du foyer. Une année pas encore relue reprend la précédente, « à confirmer ».</p>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-1">6. Déclaration : d’où vient chaque ligne</h3>
        <p className="text-sm text-slate-600 mb-3">
          Page Impôts, à hauteur des parts : chaque montant compte l’année de sa date (encaissement, paiement, échéance) avec la
          quote-part à cette date. Une colonne de la 2044 par bien ; dans un foyer de deux comptes, les biens des deux déclarants.
          Intérêts payés avant la location (construction, VEFA) : déduits, si le bien est destiné à la location et loué dès son
          achèvement ; le déficit qu’ils créent ne s’impute que sur les revenus fonciers des dix années suivantes.
        </p>
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-100">
            {RETURN_LINES.map(([code, text]) => (
              <tr key={code}><td className="py-1.5 pr-3 font-mono text-xs text-slate-500 whitespace-nowrap align-top">{code}</td><td className="py-1.5 text-slate-600">{text}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-1">7. Réduction Pinel</h3>
        <p className="text-sm text-slate-600 mb-3">
          Acquisitions du 1er septembre 2014 au 31 décembre 2024. Base : prix de revient, dans la limite de 5 500 €/m² de surface
          habitable et de 300 000 € par contribuable et par an, à hauteur de la part du foyer à l’acquisition. La réduction
          commence l’année de l’achèvement (ou de l’acquisition d’un logement déjà achevé) et s’étale par parts égales : 1/6 ou
          1/9 par an pendant l’engagement initial, 1/3 par an pendant une prorogation de 3 ans. Le logement doit être loué dans
          les 12 mois suivant l’achèvement. Pinel + : quartier prioritaire ou critères de qualité, taux non réduits.
        </p>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="font-medium pb-2">Taux (métropole)</th><th className="font-medium pb-2">Engagement de 6 ans</th><th className="font-medium pb-2">Engagement de 9 ans</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {PINEL_RATES.map(([who, six, nine]) => <tr key={who}><td className="py-1.5 pr-3">{who}</td><td className="py-1.5 pr-3 text-slate-600">{six}</td><td className="py-1.5 text-slate-600">{nine}</td></tr>)}
          </tbody>
        </table>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-1">8. Location meublée au réel (LMNP)</h3>
        <p className="text-sm text-slate-600 mb-3">
          L’application prépare le dossier du comptable, qui établit la liasse 2031 / 2033 (télédéclaration). Calcul du bien
          entier, puis part du foyer dans la déclaration (onglet <Link to="/lmnp" className="text-indigo-600 hover:underline">LMNP au réel</Link>).
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-600">
          <li>Recettes : loyers et charges encaissés. Charges : dépenses de l’année en entier, entretien et réparations, intérêts, assurance et frais d’emprunt.</li>
          <li>Immobilisations : prix d’acquisition (frais compris) réparti en composants (grille proposée : terrain 15 % non amortissable, gros œuvre 50 % sur 50 ans, façade et toiture 10 % sur 25 ans, installations 15 % sur 20 ans, agencements 10 % sur 10 ans), mobilier sur 7 ans, travaux d’amélioration sur 10 ans ; tout est modifiable.</li>
          <li>Amortissement linéaire, prorata temporis la première année (jours, base 360).</li>
          <li>L’amortissement ne peut ni créer ni augmenter un déficit (CGI art. 39 C) : il se déduit dans la limite du résultat avant amortissements, la dotation de l’année d’abord ; le surplus est différé, sans limite de durée.</li>
          <li>Déficit (charges supérieures aux recettes) : imputable sur les seules locations meublées non professionnelles des 10 années suivantes (CGI art. 156 I 1° ter).</li>
          <li>Reprise : les années avant l’ouverture du suivi viennent de la dernière liasse (amortissements déjà pratiqués par composant, amortissements différés, déficits restants).</li>
          <li>Cession depuis le 15 février 2025 : les amortissements déduits réduisent le prix d’acquisition retenu pour la plus-value.</li>
        </ul>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-2">9. Simplifications à reprendre</h3>
        <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-600">{LIMITS.map(l => <li key={l}>{l}</li>)}</ul>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-2">Sources</h3>
        <ul className="space-y-1.5 text-sm">
          {SOURCES.map(s => <li key={s.label}>{s.href
            ? <a href={s.href} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">{s.label}</a>
            : <span className="text-slate-600">{s.label}</span>}</li>)}
        </ul>
        <p className="text-xs text-slate-400 mt-3">Règles relues le {RULES_CHECKED_ON}. Aide à la déclaration, pas un conseil fiscal : en cas de doute, la notice de l’année ou les impôts font foi.</p>
      </Card>

      <Link to="/interventions" className="inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline">Voir les interventions<ChevronRight size={15} /></Link>
    </div>
  )
}
