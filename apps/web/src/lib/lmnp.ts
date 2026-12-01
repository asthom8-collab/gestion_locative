import type { LmnpAssetKind } from '../types'

/** Libellés des composants ; grille proposée, identique à celle de l'API (apps/api/src/lib/lmnp.ts). */
export const LMNP_KINDS: Record<LmnpAssetKind, string> = {
  LAND: 'Terrain', STRUCTURE: 'Gros œuvre', ROOF_FACADE: 'Façade, toiture', INSTALLATIONS: 'Installations',
  FITTINGS: 'Agencements', FURNITURE: 'Mobilier', WORKS: 'Travaux', OTHER: 'Autre',
}
export const LMNP_DEFAULT_YEARS: Record<LmnpAssetKind, number> = {
  LAND: 0, STRUCTURE: 50, ROOF_FACADE: 25, INSTALLATIONS: 20, FITTINGS: 10, FURNITURE: 7, WORKS: 10, OTHER: 10,
}
export const LMNP_GRID: { kind: LmnpAssetKind; label: string; pct: number; years: number }[] = [
  { kind: 'LAND', label: 'Terrain (non amortissable)', pct: 15, years: 0 },
  { kind: 'STRUCTURE', label: 'Gros œuvre', pct: 50, years: 50 },
  { kind: 'ROOF_FACADE', label: 'Façade, toiture, étanchéité', pct: 10, years: 25 },
  { kind: 'INSTALLATIONS', label: 'Installations techniques', pct: 15, years: 20 },
  { kind: 'FITTINGS', label: 'Agencements intérieurs', pct: 10, years: 10 },
]
export const FURNITURE_YEARS = 7

/** Montant saisi en français (espaces, virgule) ; NaN si invalide. */
export const parseAmount = (s: string) => (s.trim() === '' ? 0 : Number(s.replace(/[\s  ]/g, '').replace(',', '.')))
