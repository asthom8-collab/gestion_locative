import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { TaxRegime } from '../types'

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
    },
  })
}

export const useSetTaxProfile = () =>
  useProfileMutation(({ year, landRegime, furnishedRegime }: { year: number; landRegime: TaxRegime; furnishedRegime: TaxRegime }) =>
    api.tax.setProfile(year, { landRegime, furnishedRegime }))
export const useDeleteTaxProfile = () => useProfileMutation((year: number) => api.tax.deleteProfile(year))
