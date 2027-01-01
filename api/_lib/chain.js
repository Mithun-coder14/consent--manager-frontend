import { createPublicClient, http, parseAbi, zeroAddress } from 'viem'
import { base, baseSepolia } from 'viem/chains'

// ---------- Live registry (AgreementRegistryV2 on Base mainnet) ----------

const V2_DEFAULT_ADDRESS = '0x52367eb37ec46d34230925d3b28d531bed9cdaf0'

const mainnetClient = createPublicClient({
  chain: base,
  transport: http(process.env.BASE_RPC_URL || 'https://mainnet.base.org'),
})

const v2Abi = parseAbi([
  'struct Agreement { bytes32 id; string agreementType; string title; string description; string ipfsCID; bytes32 contentHash; address partyA; string partyAName; address partyB; string partyBName; bool signedByA; bool signedByB; uint256 createdAt; uint256 startDate; uint256 endDate; uint256 signedAt; uint8 status; bytes32 previousAgreementId; address inviteSigner; }',
  'function getAgreement(bytes32 id) view returns (Agreement)',
])

export async function readAgreementV2(agreementId) {
  const agreement = await mainnetClient.readContract({
    address: process.env.AGREEMENT_REGISTRY_ADDRESS || V2_DEFAULT_ADDRESS,
    abi: v2Abi,
    functionName: 'getAgreement',
    args: [agreementId],
  })
  if (!agreement || agreement.partyA === zeroAddress) return null
  return agreement
}

// ---------- LexChain V4 (in development) ----------

const isMainnet = process.env.LEXCHAIN_NETWORK === 'mainnet'
const address = process.env.LEXCHAIN_ADDRESS

const client = createPublicClient({
  chain: isMainnet ? base : baseSepolia,
  transport: http(isMainnet ? 'https://mainnet.base.org' : 'https://sepolia.base.org'),
})

const abi = parseAbi([
  'struct Party { address wallet; string name; address inviteSigner; uint64 joinedAt; }',
  'struct Member { address wallet; string name; string role; uint8 partyIndex; bool active; uint64 addedAt; address inviteSigner; }',
  'struct Version { string ipfsCID; bytes32 contentHash; string note; uint64 newEndDate; address proposedBy; uint64 proposedAt; uint64 activatedAt; uint8 signCount; uint8 status; }',
  'function getParties(bytes32 id) view returns (Party[])',
  'function getMembers(bytes32 id) view returns (Member[])',
  'function getVersions(bytes32 id) view returns (Version[])',
])

export async function readAgreementAccess(agreementId) {
  const read = (functionName) => client.readContract({ address, abi, functionName, args: [agreementId] })
  const [parties, members, versions] = await Promise.all([
    read('getParties'),
    read('getMembers'),
    read('getVersions'),
  ])
  return { parties, members, versions }
}
