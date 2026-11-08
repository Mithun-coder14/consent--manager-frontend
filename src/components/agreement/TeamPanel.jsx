import { useState } from 'react'
import { parseEventLogs, isAddress, zeroAddress } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { LEXCHAIN_ABI } from '../../contracts/config'
import { S, isZero, formatDate, buildInviteLink, saveInvite, loadInvites } from '../../lexchain'

function TeamPanel({ id, parties, members, acks, myParty, myMember, status, busy, run, setError, currentVersionNumber }) {
  const [form, setForm] = useState(null) // { name, role, mode, wallet }
  const [newLink, setNewLink] = useState(null)
  const [copied, setCopied] = useState(null)

  const storedInvites = loadInvites(id)
  const closed = status === S.CANCELLED || status === S.DECLINED
  const canAdd = myParty >= 0 && !closed

  const copy = (text, key) => {
    navigator.clipboard.writeText(text)
    setCopied(key)
    setTimeout(() => setCopied(null), 2000)
  }

  const submit = async () => {
    if (!form.name.trim()) return setError('Enter the team member\'s name.')
    if (form.mode === 'wallet' && !isAddress(form.wallet.trim())) return setError('Enter a valid wallet address.')

    const inviteKey = form.mode === 'invite' ? generatePrivateKey() : null
    const result = await run('add-member', 'addMember', [
      id,
      BigInt(myParty),
      form.mode === 'wallet' ? form.wallet.trim() : zeroAddress,
      form.name.trim(),
      form.role.trim(),
      inviteKey ? privateKeyToAccount(inviteKey).address : zeroAddress,
    ], 'Team member added.', 'member_added')

    if (!result) return
    const [event] = parseEventLogs({ abi: LEXCHAIN_ABI, eventName: 'MemberAdded', logs: result.receipt.logs })
    const memberIndex = event ? Number(event.args.memberIndex) : null
    if (inviteKey && memberIndex !== null) {
      saveInvite(id, 'member', memberIndex, inviteKey)
      setNewLink({ name: form.name.trim(), link: buildInviteLink(id, 'member', memberIndex, inviteKey) })
    }
    setForm(null)
  }

  const iCanAcknowledge = myMember >= 0 && status === S.ACTIVE && acks && Number(acks[myMember]) === 0

  return (
    <div className="card" style={{ marginBottom: '16px' }}>
      <p className="section-title">Team members</p>
      <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
        People who work under each party. They can read the agreement and confirm they've seen each new version — they don't sign.
      </p>

      {iCanAcknowledge && (
        <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--purple-dim)', marginBottom: '12px' }}>
          <p style={{ fontSize: '13px', marginBottom: '8px' }}>
            Please read version {currentVersionNumber} and confirm. Your confirmation is recorded on the blockchain.
          </p>
          <button className="btn btn-primary" style={{ width: '100%' }} disabled={!!busy}
            onClick={() => run('ack', 'acknowledgeVersion', [id, BigInt(myMember)], 'Acknowledged — recorded on-chain.', 'acknowledged')}>
            {busy === 'ack' ? <span className="pulse">⏳ Recording...</span> : `👀 I've read version ${currentVersionNumber}`}
          </button>
        </div>
      )}

      {members.length === 0 && (
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '10px' }}>No team members yet.</p>
      )}

      {members.map((m, i) => {
        const party = parties[Number(m.partyIndex)]
        const invitePending = m.active && isZero(m.wallet)
        const stored = storedInvites[`member:${i}`]
        const ownedByMe = Number(m.partyIndex) === myParty
        const ackTime = acks ? Number(acks[i]) : 0

        return (
          <div key={i} className="panel-row" style={{ opacity: m.active ? 1 : 0.5 }}>
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: '13px', fontWeight: '600' }}>
                {m.name}{i === myMember ? ' · YOU' : ''}
              </p>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {m.role || 'Team member'} · {party?.name}'s team · added {formatDate(m.addedAt)}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              {!m.active && <span className="badge badge-red">Removed</span>}
              {invitePending && <span className="badge badge-amber">Invite not opened</span>}
              {m.active && !invitePending && status === S.ACTIVE && (
                <span className={`badge ${ackTime > 0 ? 'badge-green' : 'badge-amber'}`}>
                  {ackTime > 0 ? `✓ Read v${currentVersionNumber}` : `○ Hasn't read v${currentVersionNumber}`}
                </span>
              )}
              {ownedByMe && invitePending && stored && (
                <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '11px' }}
                  onClick={() => copy(buildInviteLink(id, 'member', i, stored), `m${i}`)}>
                  {copied === `m${i}` ? 'Copied!' : 'Copy invite'}
                </button>
              )}
              {ownedByMe && m.active && (
                <button className="btn btn-danger" style={{ padding: '4px 10px', fontSize: '11px' }} disabled={!!busy}
                  onClick={() => { if (confirm(`Remove ${m.name} from your team?`)) run('remove-member', 'removeMember', [id, BigInt(i)], 'Team member removed.', 'member_removed') }}>
                  Remove
                </button>
              )}
            </div>
          </div>
        )
      })}

      {newLink && (
        <div style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border)', marginTop: '8px' }}>
          <p style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px' }}>Invite link for {newLink.name}</p>
          <input className="input" readOnly value={newLink.link} onFocus={e => e.target.select()}
            style={{ fontFamily: 'monospace', fontSize: '11px', marginBottom: '8px' }} />
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => copy(newLink.link, 'new')}>
              {copied === 'new' ? '✅ Copied!' : '🔗 Copy'}
            </button>
            <a className="btn btn-outline" style={{ flex: 1, textDecoration: 'none' }} target="_blank" rel="noopener noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`Hi ${newLink.name}, you've been added to an agreement on LexChain: ${newLink.link}`)}`}>
              💬 WhatsApp
            </a>
          </div>
        </div>
      )}

      {canAdd && !form && (
        <button className="btn btn-outline" style={{ width: '100%', marginTop: '8px' }}
          onClick={() => { setNewLink(null); setForm({ name: '', role: '', mode: 'invite', wallet: '' }) }}>
          + Add someone to my team
        </button>
      )}

      {canAdd && form && (
        <div style={{ marginTop: '12px', padding: '12px', borderRadius: '10px', border: '1px solid var(--border)' }}>
          <input className="input" style={{ marginBottom: '8px' }} placeholder="Name (e.g. Priya Sharma)"
            value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          <input className="input" style={{ marginBottom: '8px' }} placeholder="Role (e.g. Property Manager)"
            value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))} />

          <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
            {[{ id: 'invite', label: '🔗 Invite link' }, { id: 'wallet', label: '👛 Wallet address' }].map(m => (
              <button key={m.id} onClick={() => setForm(f => ({ ...f, mode: m.id }))}
                style={{
                  flex: 1, padding: '8px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px',
                  border: `1px solid ${form.mode === m.id ? 'var(--purple)' : 'var(--border)'}`,
                  background: form.mode === m.id ? 'var(--purple-dim)' : 'transparent',
                  color: form.mode === m.id ? 'var(--purple-bright)' : 'var(--text-muted)',
                }}>{m.label}</button>
            ))}
          </div>

          {form.mode === 'wallet' && (
            <input className="input" style={{ marginBottom: '8px' }} placeholder="0x..."
              value={form.wallet} onChange={e => setForm(f => ({ ...f, wallet: e.target.value }))} />
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setForm(null)} disabled={!!busy}>Cancel</button>
            <button className="btn btn-primary" style={{ flex: 2 }} onClick={submit} disabled={!!busy}>
              {busy === 'add-member' ? <span className="pulse">⏳ Adding...</span> : 'Add to team'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default TeamPanel