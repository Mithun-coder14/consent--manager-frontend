import Icon from './Icon'

const YEAR = new Date().getFullYear()

const STEPS = [
  { title: 'Write it or upload it', text: 'Fill in a ready template for freelance work, NDAs, loans or PG stays — or upload your own PDF.' },
  { title: 'Send one link', text: 'Share it on WhatsApp or email. The other person signs with Google or email. No app, no wallet, no printing.' },
  { title: 'Proof that stays', text: 'Both signatures and the document\'s fingerprint are recorded on a public blockchain. Any later change shows up.' },
]

const USES = [
  { icon: 'laptop', title: 'Freelance projects', text: 'Agree on scope, fee, deadline and revisions before you start — and get paid on time.' },
  { icon: 'lock', title: 'NDAs', text: 'Share an idea with a possible partner or client, with confidentiality in writing.' },
  { icon: 'rupee', title: 'Loans between people', text: 'Lend to a friend or relative with clear repayment terms, without making it awkward.' },
  { icon: 'bed', title: 'PG and room stays', text: 'Fee, deposit, notice period and house rules, agreed by both sides from day one.' },
]

const TRUST = [
  { icon: 'lock', title: 'Private documents', text: 'Files are encrypted before they leave our server. Only the people signing can open them.' },
  { icon: 'shield', title: 'Proof that outlives us', text: 'The signing record lives on the Base blockchain, not in our database. It can be checked even if Smarantic disappears.' },
  { icon: 'sparkle', title: 'Plain-language summary', text: 'AI explains every agreement in simple English and points out the clauses worth a second look.' },
  { icon: 'checkCircle', title: 'Free to sign', text: 'We cover the network fees. Nobody needs crypto or a wallet.' },
]

const FAQ = [
  {
    q: 'Is an agreement signed on Smarantic legally valid?',
    a: 'In India, a contract between two private parties generally does not need a particular type of signature to be valid. Smarantic gives you strong evidence of who agreed to what, and when. Aadhaar eSign, which carries extra legal weight under the IT Act, is on the way. Documents that the law says must be stamped or registered — property sales, powers of attorney, leases of 12 months or more — still need those steps.',
  },
  {
    q: 'Who can see my document?',
    a: 'Only the two people signing it. Documents are encrypted before they are stored, and the blockchain holds only a fingerprint of the file — never the file or your personal details.',
  },
  {
    q: 'What happens if Smarantic shuts down?',
    a: 'Your signing record stays on the public Base blockchain. With your copy of the document, anyone can recompute its fingerprint and check that it matches what both of you signed.',
  },
  {
    q: 'Do I need crypto, a wallet or an app?',
    a: 'No. You sign in with Google or email, and an account is set up for you in the background. You can add Smarantic to your home screen like an app.',
  },
  {
    q: 'Are the templates legal advice?',
    a: 'No. They are clear, balanced starting points written for everyday deals. Read them carefully, change what you need, and talk to a lawyer for anything high-stakes.',
  },
]

export default function Landing({ onStart }) {
  return (
    <div>
      <section className="hero">
        <div>
          <span className="eyebrow"><Icon name="shield" size={15} /> Free for freelancers and small businesses</span>
          <h1>Sign any agreement in minutes. <em>Prove it forever.</em></h1>
          <p className="hero-sub">
            Smarantic turns a deal into a tamper-proof record that both sides can check — without trusting anyone, including us.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary btn-lg" onClick={onStart}>
              Create your first agreement <Icon name="arrowRight" size={17} />
            </button>
            <a className="btn btn-ghost" href="#how">See how it works</a>
          </div>
          <p className="hero-note">Sign in with Google or email · No crypto · No fees</p>
        </div>

        <div className="paper" aria-hidden="true">
          <div className="row" style={{ marginBottom: 16 }}>
            <div className="type-tile"><Icon name="laptop" /></div>
            <div>
              <div style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 17 }}>Freelance Agreement</div>
              <div className="tiny muted">Website redesign · Rs. 40,000</div>
            </div>
          </div>
          {[92, 100, 84, 96, 70].map((w, i) => <div key={i} className="paper-line" style={{ width: `${w}%` }} />)}
          <div className="party-grid" style={{ marginTop: 16 }}>
            {['Bright Pixel Studio', 'Priya Raman'].map(name => (
              <div key={name} className="party signed">
                <div className="party-name" style={{ fontSize: 13 }}>{name}</div>
                <div className="party-state tiny" style={{ color: 'var(--green)' }}><Icon name="check" size={14} /> Signed</div>
              </div>
            ))}
          </div>
          <div className="paper-seal"><Icon name="shield" /> Fingerprint on the blockchain · tamper-proof</div>
        </div>
      </section>

      <section className="landing-section" id="how">
        <h2>How it works</h2>
        <p className="muted">Three steps, about two minutes.</p>
        <div className="grid-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className="feature">
              <div className="step-num">{i + 1}</div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2>Made for the deals that never get a lawyer</h2>
        <p className="muted">Too small for a law firm, too important for a WhatsApp message.</p>
        <div className="grid-4">
          {USES.map(u => (
            <div key={u.title} className="feature">
              <div className="type-tile"><Icon name={u.icon} /></div>
              <h3>{u.title}</h3>
              <p>{u.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2>Why people trust it</h2>
        <div className="grid-4">
          {TRUST.map(t => (
            <div key={t.title} className="feature">
              <div className="type-tile"><Icon name={t.icon} /></div>
              <h3>{t.title}</h3>
              <p>{t.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2>Questions</h2>
        <div className="faq">
          {FAQ.map(f => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
        <div style={{ textAlign: 'center', marginTop: 40 }}>
          <button className="btn btn-primary btn-lg" onClick={onStart}>
            Create your first agreement <Icon name="arrowRight" size={17} />
          </button>
        </div>
      </section>

      <footer className="footer">
        <span>© {YEAR} Smarantic · from <em>smaran</em>, Sanskrit for remembrance</span>
        <span>Templates are a starting point, not legal advice.</span>
      </footer>
    </div>
  )
}
