import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { PinelInput, TaxRegime } from '../types'

export const useTaxProfile = () => useQuery({ queryKey: ['tax-profile'], queryFn: api.tax.profile })
export const useTaxParameters = () => useQuery({ queryKey: ['tax-parameters'], queryFn: api.tax.parameters, staleTime: Infinity })

/** Changer le régime du foyer change le traitement fiscal des interventions et des dépenses. */
function useProfileMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      qc.setQueryData(['tax-profile'], data)
      qc.invalidateQueries({ queryKey: ['interventions'] })
      qc.invalidateQueries({ queryKey: ['expenses'] })
      qc.invalidateQueries({ queryKey: ['loans'] })
      qc.invalidateQueries({ queryKey: ['tax-return'] })
    },
  })
}

export const useSetTaxProfile = () =>
  useProfileMutation(({ year, landRegime, furnishedRegime }: { year: number; landRegime: TaxRegime; furnishedRegime: TaxRegime }) =>
    api.tax.setProfile(year, { landRegime, furnishedRegime }))
export const useDeleteTaxProfile = () => useProfileMutation((year: number) => api.tax.deleteProfile(year))

export const useHousehold = () => useQuery({ queryKey: ['household'], queryFn: api.tax.household })
export const useTaxReturnPeople = () => useQuery({ queryKey: ['tax-return', 'people'], queryFn: api.tax.people })
export const useTaxReturn = (year: number, forUserId?: string) =>
  useQuery({ queryKey: ['tax-return', year, forUserId ?? null], queryFn: () => api.tax.taxReturn(year, forUserId) })

/** Relier ou délier le foyer change le régime appliqué partout et le contenu de la déclaration. */
function useHouseholdMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      qc.setQueryData(['household'], data)
      for (const key of ['tax-profile', 'tax-return', 'interventions', 'expenses', 'loans']) qc.invalidateQueries({ queryKey: [key] })
    },
  })
}
export const useInviteHousehold = () => useHouseholdMutation((email: string) => api.tax.invite(email))
export const useAcceptHousehold = () => useHouseholdMutation((_: void) => api.tax.accept())
export const useLeaveHousehold = () => useHouseholdMutation((_: void) => api.tax.leave())

export const usePinel = () => useQuery({ queryKey: ['pinel'], queryFn: api.tax.pinel })
function usePinelMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['pinel'] }); qc.invalidateQueries({ queryKey: ['tax-return'] }) },
  })
}
export const useSetPinel = () => usePinelMutation(({ propertyId, data }: { propertyId: string; data: PinelInput }) => api.tax.setPinel(propertyId, data))
export const useDeletePinel = () => usePinelMutation((propertyId: string) => api.tax.deletePinel(propertyId))
