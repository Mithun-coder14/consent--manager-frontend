import { useReadContract } from 'wagmi'
import { LEXCHAIN_ADDRESS, LEXCHAIN_ABI } from '../../contracts/config'

const q = (functionName, args, enabled = true) => ({
  address: LEXCHAIN_ADDRESS,
  abi: LEXCHAIN_ABI,
  functionName,
  args,
  query: { enabled },
})

export function useAgreementData(id) {
  const agreement = useReadContract(q('getAgreement', [id], !!id))
  const parties = useReadContract(q('getParties', [id], !!id))
  const versions = useReadContract(q('getVersions', [id], !!id))
  const members = useReadContract(q('getMembers', [id], !!id))

  const a = agreement.data
  const current = a ? BigInt(a.currentVersion) : 0n
  const pending = a && Number(a.pendingVersion) > 0 ? BigInt(Number(a.pendingVersion) - 1) : null

  const sigs = useReadContract(q('getSignatures', [id, current], !!a))
  const pendingSigs = useReadContract(q('getSignatures', [id, pending ?? 0n], pending !== null))
  const acks = useReadContract(q('getAcknowledgements', [id, current], !!a))

  const refetch = async () => {
    await Promise.all([agreement.refetch(), parties.refetch(), versions.refetch(), members.refetch()])
    await Promise.all([sigs.refetch(), acks.refetch(), pending !== null ? pendingSigs.refetch() : null])
  }

  return {
    a,
    parties: parties.data,
    versions: versions.data,
    members: members.data,
    sigs: sigs.data,
    pendingSigs: pendingSigs.data,
    pendingIndex: pending === null ? null : Number(pending),
    acks: acks.data,
    loading: !a || !parties.data || !versions.data || !members.data,
    notFound: !!agreement.error,
    refetch,
  }
}