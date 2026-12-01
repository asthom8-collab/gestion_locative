import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { LmnpAssetInput, LmnpSetup } from '../types'

export const useLmnp = (year: number) => useQuery({ queryKey: ['lmnp', year], queryFn: () => api.lmnp.list(year) })

/** Toute saisie change les amortissements, le résultat et donc la déclaration et le traitement des travaux. */
function useLmnpMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { for (const key of ['lmnp', 'tax-return', 'interventions']) qc.invalidateQueries({ queryKey: [key] }) },
  })
}
export const useSetLmnpSetup = () => useLmnpMutation(({ propertyId, data }: { propertyId: string; data: LmnpSetup }) => api.lmnp.setSetup(propertyId, data))
export const useDeleteLmnpSetup = () => useLmnpMutation((propertyId: string) => api.lmnp.deleteSetup(propertyId))
export const useLmnpGrid = () =>
  useLmnpMutation(({ propertyId, data }: { propertyId: string; data: { price: number; startDate: string; furniture: number } }) => api.lmnp.grid(propertyId, data))
export const useSaveLmnpAsset = () =>
  useLmnpMutation(({ id, propertyId, data }: { id?: string; propertyId: string; data: LmnpAssetInput }) =>
    id ? api.lmnp.updateAsset(id, data) : api.lmnp.createAsset(propertyId, data))
export const useDeleteLmnpAsset = () => useLmnpMutation((id: string) => api.lmnp.deleteAsset(id))
export const useCapitalize = () => useLmnpMutation((interventionId: string) => api.lmnp.capitalize(interventionId))
