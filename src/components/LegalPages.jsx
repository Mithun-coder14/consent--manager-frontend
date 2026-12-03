const UPDATED = '3 December 2026'

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: '20px' }}>
      <p style={{ fontSize: '15px', fontWeight: '700', marginBottom: '8px' }}>{title}</p>
      <div style={{ fontSize: '13px', color: 'var(--text-dim)', lineHeight: '1.7' }}>{children}</div>
    </div>
  )
}

const draftNotice = (
  <div className="tx-status pending" style={{ marginBottom: '20px' }}>
    <span>⚖️</span>
    <span style={{ fontSize: '12px' }}>Draft — to be reviewed by a qualified lawyer before public launch.</span>
  </div>
)

export function TermsPage() {
  return (
    <div className="card">
      <p style={{ fontSize: '22px', fontWeight: '700', marginBottom: '4px' }}>Terms of Use</p>
      <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '16px' }}>Last updated {UPDATED}</p>
      {draftNotice}

      <Section title="1. What LexChain is">
        LexChain is a software platform that lets people create, sign, amend and manage agreements, and records
        each agreement's fingerprint, versions and signatures on a public blockchain (Base). LexChain is a technology
        provider — it is not a law firm and does not give legal advice.
      </Section>
      <Section title="2. Your responsibility for agreements">
        You are responsible for the content of the agreements you create or sign, and for making sure they are lawful
        and suitable for your purpose. Some documents in India have additional legal requirements — for example
        registration, stamp duty, notarisation or specific forms of electronic signature. Using LexChain does not by
        itself satisfy those requirements. If in doubt, consult a lawyer.
      </Section>
      <Section title="3. Records on the blockchain are permanent">
        Agreement titles, descriptions, party names, dates, document fingerprints and signature records are written
        to a public blockchain. Anyone can view them, and they cannot be edited or deleted — by you, by other parties
        or by LexChain. Do not put confidential information in titles, descriptions or names.
      </Section>
      <Section title="4. Documents and access">
        Documents are encrypted before upload. Access is granted only to the parties and team members recorded on the
        agreement, or to people holding a valid invite link. Invite links work like keys — anyone with the link can
        join as the invited person, so share them only with the intended recipient.
      </Section>
      <Section title="5. AI summaries">
        AI explanations and comparisons are provided for convenience only. They may be incomplete or wrong and are not
        legal advice. Always read the actual document before signing.
      </Section>
      <Section title="6. Acceptable use">
        You must not use LexChain for unlawful purposes, to impersonate others, to create fraudulent agreements,
        or to upload content you have no right to share.
      </Section>
      <Section title="7. Service availability">
        LexChain is provided "as is". It may change, pause or be unavailable at times. On-chain records remain on the
        blockchain regardless of LexChain's availability.
      </Section>
      <Section title="8. Limitation of liability">
        To the extent permitted by law, LexChain is not liable for losses arising from the content of agreements,
        disputes between parties, or misuse of invite links.
      </Section>
      <Section title="9. Governing law">
        These terms are governed by the laws of India, and courts in Bengaluru, Karnataka have jurisdiction.
      </Section>
      <Section title="10. Contact">
        Questions about these terms: <em>contact email to be added</em>.
      </Section>
    </div>
  )
}

export function PrivacyPage() {
  return (
    <div className="card">
      <p style={{ fontSize: '22px', fontWeight: '700', marginBottom: '4px' }}>Privacy Policy</p>
      <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '16px' }}>Last updated {UPDATED}</p>
      {draftNotice}

      <Section title="1. What we collect">
        <strong>Account:</strong> the email or Google account you sign in with, and the wallet addresses created for you.<br />
        <strong>Agreements:</strong> titles, descriptions, party and team member names, dates, document fingerprints and
        signature times.<br />
        <strong>Documents:</strong> the files you upload, stored encrypted.
      </Section>
      <Section title="2. What is public">
        Agreement titles, descriptions, names, dates, wallet addresses, document fingerprints and signature records are
        stored on a public blockchain and are visible to anyone. Document contents are not public — they are encrypted.
      </Section>
      <Section title="3. How documents are protected">
        Documents are encrypted in your browser before upload. Decryption keys are released only to people the
        blockchain records as parties or active team members, or to holders of a valid invite. LexChain's servers manage
        these keys and could technically decrypt documents; we only do so to provide the service.
      </Section>
      <Section title="4. AI processing">
        When you choose to use an AI summary or comparison, the document's text is sent to our AI provider to generate
        the explanation. Documents are not sent for AI processing unless you request it.
      </Section>
      <Section title="5. Service providers">
        Privy (sign-in and wallets), Coinbase Developer Platform (transaction sponsorship), Pinata / IPFS (encrypted file
        storage), Groq (AI processing), Vercel (hosting) and the Base blockchain.
      </Section>
      <Section title="6. Retention and deletion">
        On-chain records are permanent and cannot be deleted. You can ask us to delete your account information held by
        LexChain and its providers, but this cannot remove blockchain records.
      </Section>
      <Section title="7. Your rights">
        Under India's Digital Personal Data Protection Act, 2023 you may request access to, correction of, or deletion of
        your personal data (subject to the blockchain limits above), and you may raise grievances with us.
      </Section>
      <Section title="8. Contact">
        Privacy questions and grievances: <em>contact email to be added</em>.
      </Section>
    </div>
  )
}