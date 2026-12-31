import { useReadContract } from 'wagmi'
import { useNavigate } from 'react-router-dom'
import { zeroAddress } from 'viem'
import { AGREEMENT_REGISTRY_ADDRESS, AGREEMENT_REGISTRY_ABI } from '../contracts/config'
import { useLexWallet } from '../useLexWallet'
import { typeInfo, STATUS, formatDate } from '../agreementTypes'
import Icon from './Icon'

function AgreementCard({ agreementId, currentAddress, onClick }) {
  const { data: agreement } = useReadContract({
    address: AGREEMENT_REGISTRY_ADDRESS,
    abi: AGREEMENT_REGISTRY_ABI,
    functionName: 'getAgreement',
    args: [agreementId],
  })

  if (!agreement) return (
    <div className="card" style={{ padding: 18 }}>
      <div className="row">
        <div className="type-tile pulse" />
        <div className="pulse muted small">Loading…</div>
      </div>
    </div>
  )

  const status = Number(agreement.status)
  const me = currentAddress?.toLowerCase()
  const isPartyA = agreement.partyA?.toLowerCase() === me
  const isPartyB = agreement.partyB?.toLowerCase() === me
  const needsMe = status === 1 && ((isPartyA && !agreement.signedByA) || (isPartyB && !agreement.signedByB))
  const waitingForInvite = status === 1 && agreement.partyB?.toLowerCase() === zeroAddress
  const type = typeInfo(agreement.agreementType)
  const other = isPartyA ? (agreement.partyBName || 'Invited person') : agreement.partyAName
  const signedCount = Number(agreement.signedByA) + Number(agreement.signedByB)

  return (
    <div className="card card-link" style={{ padding: 18 }} onClick={onClick}
      role="button" tabIndex={0} onKeyDown={e => e.key === 'Enter' && onClick()}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="type-tile"><Icon name={type.icon} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 6 }}>
            <p style={{ fontWeight: 600, fontSize: 15.5, overflowWrap: 'anywhere', flex: '1 1 200px' }}>{agreement.title}</p>
            <span className={`badge ${needsMe ? 'badge-accent' : STATUS[status]?.badge}`}>
              {needsMe ? 'Needs your signature' : STATUS[status]?.label}
            </span>
          </div>
          <p className="small muted" style={{ marginTop: 3 }}>
            {type.label} · {isPartyA ? 'with' : 'from'} {other}
          </p>
          <p className="tiny muted" style={{ marginTop: 6 }}>
            {waitingForInvite ? 'Invite not opened yet' : `${signedCount} of 2 signed`} · Ends {formatDate(agreement.endDate)}
          </p>
        </div>
      </div>
    </div>
  )
}

function AgreementsList() {
  const { address, ready } = useLexWallet()
  const navigate = useNavigate()

  const { data: agreementIds, isLoading } = useReadContract({
    address: AGREEMENT_REGISTRY_ADDRESS,
    abi: AGREEMENT_REGISTRY_ABI,
    functionName: 'getAgreementsByParty',
    args: [address],
    query: { enabled: !!address },
  })

  const header = (
    <div className="row-between" style={{ marginBottom: 22 }}>
      <div>
        <h1 className="page-title">Your agreements</h1>
        <p className="page-sub">Everything you've signed or sent, in one place.</p>
      </div>
      <button className="btn btn-primary" onClick={() => navigate('/create')}>
        <Icon name="plus" size={17} /> New
      </button>
    </div>
  )

  if (!ready || isLoading) return (
    <div>
      {header}
      <div className="empty-state"><p className="pulse">Loading your agreements…</p></div>
    </div>
  )

  if (!agreementIds || agreementIds.length === 0) return (
    <div>
      {header}
      <div className="card empty-state">
        <div className="icon"><Icon name="file" size={26} /></div>
        <p style={{ fontSize: 17, fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>No agreements yet</p>
        <p style={{ marginBottom: 22 }}>
          Start from a template for freelance work, an NDA, a loan or a PG stay — or upload your own document.
        </p>
        <button className="btn btn-primary" onClick={() => navigate('/create')}>
          <Icon name="plus" size={17} /> Create an agreement
        </button>
      </div>
    </div>
  )

  return (
    <div>
      {header}
      <p className="section-title">
        {agreementIds.length} agreement{agreementIds.length !== 1 ? 's' : ''}
      </p>
      {[...agreementIds].reverse().map(id => (
        <AgreementCard key={id} agreementId={id} currentAddress={address}
          onClick={() => navigate(`/agreement/${id}`)} />
      ))}
    </div>
  )
}

export default AgreementsList
