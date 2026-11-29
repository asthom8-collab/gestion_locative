import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { LoanFilter, LoanUpdate, ManualLoanInput } from '../types'

export const useLoans = (filter: LoanFilter = {}) =>
  useQuery({ queryKey: ['loans', filter], queryFn: () => api.loans.list(filter) })

export const useLoan = (id: string | null) =>
  useQuery({ queryKey: ['loans', 'detail', id], queryFn: () => api.loans.get(id!), enabled: !!id })

/** Aperçu du PDF : une mutation, rien n'est enregistré. */
export const useLoanPreview = () => useMutation({ mutationFn: (file: File) => api.loans.preview(file) })

function useLoanMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['loans'] })
      qc.invalidateQueries({ queryKey: ['documents'] }) // le tableau PDF est rangé dans les documents du bien
    },
  })
}

export const useImportLoan = () =>
  useLoanMutation((p: { propertyId: string; file: File; label?: string; replace?: string }) => api.loans.import(p))
export const useCreateLoan = () => useLoanMutation((data: ManualLoanInput) => api.loans.create(data))
export const useUpdateLoan = () => useLoanMutation(({ id, data }: { id: string; data: LoanUpdate }) => api.loans.update(id, data))
export const useDeleteLoan = () => useLoanMutation((id: string) => api.loans.delete(id))
