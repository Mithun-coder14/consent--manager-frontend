// Fill-in agreement templates for freelancers, small businesses and everyday deals.
// Each template turns the form values into a titled list of clauses, which makePdf() renders.

export const money = (v) => `Rs. ${Number(v || 0).toLocaleString('en-IN')}`

// Dates are plain calendar days ('YYYY-MM-DD'), handled in UTC so the user's time zone can't shift them.
const parseDay = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export const longDate = (iso) =>
  iso ? parseDay(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : ''

const addMonths = (iso, months) => {
  if (!iso) return ''
  const d = parseDay(iso)
  d.setUTCMonth(d.getUTCMonth() + Number(months || 0))
  return d.toISOString().slice(0, 10)
}

const addYears = (iso, years) => addMonths(iso, Number(years || 0) * 12)

export const todayISO = () => {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const PAYMENT_TERMS = {
  'advance-50': '50% of the fee before work starts, and the remaining 50% on delivery',
  'on-delivery': 'the full fee on delivery of the work',
  milestones: 'in instalments as each milestone listed in the scope is delivered',
  monthly: 'monthly, by invoice at the end of each month',
}

export const TEMPLATES = [
  {
    id: 'freelance-service',
    agreementType: 'freelance',
    name: 'Freelance project',
    tagline: 'Scope, fee, deadline, revisions and who owns the work.',
    fields: [
      { key: 'clientName', label: 'Client name', placeholder: 'e.g. Bright Pixel Studio' },
      { key: 'freelancerName', label: 'Freelancer name', placeholder: 'e.g. Priya Raman' },
      { key: 'project', label: 'Project', placeholder: 'e.g. Website redesign for the bakery' },
      { key: 'scope', label: 'What will be delivered', type: 'textarea', placeholder: 'e.g. 5-page responsive website, logo files, 1 month of bug fixes' },
      { key: 'fee', label: 'Total fee (Rs.)', type: 'number', placeholder: '40000' },
      { key: 'payment', label: 'Payment terms', type: 'select', options: [
        { value: 'advance-50', label: '50% advance, 50% on delivery' },
        { value: 'on-delivery', label: '100% on delivery' },
        { value: 'milestones', label: 'By milestones' },
        { value: 'monthly', label: 'Monthly invoices' },
      ] },
      { key: 'deadline', label: 'Delivery date', type: 'date' },
      { key: 'revisions', label: 'Rounds of revisions included', type: 'number', placeholder: '2' },
      { key: 'city', label: 'City for any legal dispute', placeholder: 'e.g. Bengaluru' },
    ],
    defaults: { payment: 'advance-50', revisions: '2' },
    title: (v) => `Freelance Agreement - ${v.project}`,
    endDate: (v) => addMonths(v.deadline, 1),
    build: (v) => ({
      title: 'Freelance Services Agreement',
      parties: [
        { role: 'Client', name: v.clientName },
        { role: 'Freelancer', name: v.freelancerName },
      ],
      intro: `This agreement is made on ${longDate(todayISO())} between ${v.clientName} ("Client") and ${v.freelancerName} ("Freelancer") for the project: ${v.project}.`,
      clauses: [
        { heading: 'Scope of work', text: `The Freelancer will deliver the following: ${v.scope}. Any work outside this scope will be agreed in writing, with its own fee and timeline, before it starts.` },
        { heading: 'Fee and payment', text: `The Client will pay a total fee of ${money(v.fee)}, payable ${PAYMENT_TERMS[v.payment]}. Payments are due within 7 days of each invoice. Applicable taxes, if any, are in addition to the fee.` },
        { heading: 'Timeline', text: `The Freelancer will deliver the work by ${longDate(v.deadline)}. If the Client is late in giving feedback, content or approvals, the delivery date moves by the same number of days.` },
        { heading: 'Revisions', text: `The fee includes ${v.revisions} round(s) of revisions. Further revisions will be charged at a rate agreed in writing before the work is done.` },
        { heading: 'Ownership of the work', text: 'Once the Client has paid the full fee, ownership of the final deliverables passes to the Client. Until then, the Freelancer keeps ownership. The Freelancer may show the work in a portfolio unless the Client asks in writing for it to be kept private.' },
        { heading: 'Confidentiality', text: 'Each party will keep the other\'s non-public business information confidential and use it only for this project.' },
        { heading: 'Independent work', text: 'The Freelancer works as an independent professional, not as an employee of the Client, and is responsible for their own taxes and equipment.' },
        { heading: 'Ending the agreement early', text: 'Either party may end this agreement with 7 days\' written notice. The Client will pay for all work completed up to the date it ends.' },
        { heading: 'Limit of liability', text: `Neither party will be liable to the other for indirect losses. Each party's total liability under this agreement is limited to ${money(v.fee)}.` },
        { heading: 'Law and disputes', text: `This agreement is governed by the laws of India. The parties will first try to settle any dispute by discussion. If that fails, the courts at ${v.city} will have jurisdiction.` },
        { heading: 'Whole agreement', text: 'This document is the complete agreement between the parties for this project. Changes are valid only if both parties agree to them in writing.' },
      ],
    }),
  },
  {
    id: 'mutual-nda',
    agreementType: 'nda',
    name: 'Mutual NDA',
    tagline: 'Both sides keep shared business information private.',
    fields: [
      { key: 'partyAName', label: 'First party', placeholder: 'e.g. Nexa Labs Pvt Ltd' },
      { key: 'partyBName', label: 'Second party', placeholder: 'e.g. Arun Kumar' },
      { key: 'purpose', label: 'Why information is being shared', type: 'textarea', placeholder: 'e.g. To discuss a possible partnership on a payments app' },
      { key: 'years', label: 'Confidentiality lasts (years)', type: 'number', placeholder: '2' },
      { key: 'city', label: 'City for any legal dispute', placeholder: 'e.g. Chennai' },
    ],
    defaults: { years: '2' },
    title: (v) => `Mutual NDA - ${v.partyAName} and ${v.partyBName}`,
    endDate: (v) => addYears(todayISO(), v.years),
    build: (v) => ({
      title: 'Mutual Non-Disclosure Agreement',
      parties: [
        { role: 'First party', name: v.partyAName },
        { role: 'Second party', name: v.partyBName },
      ],
      intro: `This agreement is made on ${longDate(todayISO())} between ${v.partyAName} and ${v.partyBName}, each a "Party", so that they can share information for this purpose: ${v.purpose}.`,
      clauses: [
        { heading: 'Confidential information', text: 'Confidential information means any non-public information one Party shares with the other for the purpose above, in any form, including business plans, code, designs, customer data, pricing and finances.' },
        { heading: 'What each Party will do', text: 'The receiving Party will keep confidential information private, use it only for the purpose above, and share it only with its own people who need to know it and are bound to keep it private.' },
        { heading: 'What is not covered', text: 'This agreement does not cover information that is already public through no fault of the receiving Party, that the receiving Party already knew, that it receives lawfully from someone else, or that it develops independently.' },
        { heading: 'Disclosure required by law', text: 'If the law or a court requires disclosure, the receiving Party may disclose only what is required and will tell the other Party first where it is allowed to.' },
        { heading: 'How long it lasts', text: `These obligations last for ${v.years} year(s) from the date of this agreement.` },
        { heading: 'Returning information', text: 'When asked, the receiving Party will return or delete the confidential information it holds.' },
        { heading: 'No other rights', text: 'Sharing information does not give the receiving Party any ownership or licence over it, and neither Party is obliged to enter into any further deal.' },
        { heading: 'Remedies', text: 'A breach may cause harm that money cannot fully repair, so the affected Party may seek an injunction in addition to any other remedy.' },
        { heading: 'Law and disputes', text: `This agreement is governed by the laws of India, and the courts at ${v.city} will have jurisdiction.` },
      ],
    }),
  },
  {
    id: 'personal-loan',
    agreementType: 'loan',
    name: 'Loan between people',
    tagline: 'Money lent to a friend, relative or colleague, with repayment terms.',
    note: 'Some states charge stamp duty on loan agreements. Check your state\'s rules if the amount is large.',
    fields: [
      { key: 'lenderName', label: 'Lender (gives the money)', placeholder: 'e.g. Karthik S' },
      { key: 'borrowerName', label: 'Borrower (receives the money)', placeholder: 'e.g. Deepa M' },
      { key: 'amount', label: 'Amount (Rs.)', type: 'number', placeholder: '50000' },
      { key: 'method', label: 'How the money is paid', type: 'select', options: [
        { value: 'bank transfer', label: 'Bank transfer / UPI' },
        { value: 'cash', label: 'Cash' },
        { value: 'cheque', label: 'Cheque' },
      ] },
      { key: 'interest', label: 'Interest per year (%) — 0 for none', type: 'number', placeholder: '0' },
      { key: 'repayment', label: 'Repayment', type: 'select', options: [
        { value: 'lump', label: 'All at once by a date' },
        { value: 'monthly', label: 'Monthly instalments' },
      ] },
      { key: 'instalment', label: 'Monthly instalment (Rs.) — only for monthly', type: 'number', placeholder: '5000', optional: true },
      { key: 'dueDate', label: 'Fully repaid by', type: 'date' },
      { key: 'city', label: 'City for any legal dispute', placeholder: 'e.g. Bengaluru' },
    ],
    defaults: { method: 'bank transfer', interest: '0', repayment: 'lump' },
    title: (v) => `Loan Agreement - ${money(v.amount)} to ${v.borrowerName}`,
    endDate: (v) => addMonths(v.dueDate, 1),
    build: (v) => ({
      title: 'Loan Agreement',
      parties: [
        { role: 'Lender', name: v.lenderName },
        { role: 'Borrower', name: v.borrowerName },
      ],
      intro: `This agreement is made on ${longDate(todayISO())} between ${v.lenderName} ("Lender") and ${v.borrowerName} ("Borrower").`,
      clauses: [
        { heading: 'The loan', text: `The Lender lends the Borrower ${money(v.amount)}, paid by ${v.method}. By signing, the Borrower confirms receiving this amount.` },
        { heading: 'Interest', text: Number(v.interest) > 0
          ? `The loan carries simple interest of ${v.interest}% per year on the outstanding amount, from the date of this agreement until repayment.`
          : 'The loan is interest-free.' },
        { heading: 'Repayment', text: v.repayment === 'monthly'
          ? `The Borrower will repay in monthly instalments of ${money(v.instalment)}, starting one month from today, so that the full amount${Number(v.interest) > 0 ? ' with interest' : ''} is repaid by ${longDate(v.dueDate)}.`
          : `The Borrower will repay the full amount${Number(v.interest) > 0 ? ' with interest' : ''} by ${longDate(v.dueDate)}.` },
        { heading: 'Early repayment', text: 'The Borrower may repay all or part of the loan early at any time, without any penalty.' },
        { heading: 'Proof of payments', text: 'Repayments should be made by bank transfer or UPI where possible, so that both sides have a record.' },
        { heading: 'Missed payments', text: 'If a payment is missed, the Lender will remind the Borrower in writing. If it is still unpaid 30 days after the reminder, the full remaining amount becomes due at once.' },
        { heading: 'Law and disputes', text: `This agreement is governed by the laws of India, and the courts at ${v.city} will have jurisdiction.` },
      ],
    }),
  },
  {
    id: 'pg-stay',
    agreementType: 'pg',
    name: 'PG or room stay',
    tagline: 'Leave and licence for a PG bed, hostel or shared room.',
    note: 'Licence agreements usually need stamp duty, and stays of 12 months or more must be registered. This template is limited to 11 months.',
    fields: [
      { key: 'ownerName', label: 'Owner / PG operator', placeholder: 'e.g. Sri Sai PG for Men' },
      { key: 'residentName', label: 'Resident', placeholder: 'e.g. Vignesh R' },
      { key: 'address', label: 'Property address', type: 'textarea', placeholder: 'e.g. 12, 3rd Cross, Electronic City Phase 1, Bengaluru 560100' },
      { key: 'room', label: 'Room / bed', placeholder: 'e.g. Room 204, twin sharing' },
      { key: 'rent', label: 'Monthly fee (Rs.)', type: 'number', placeholder: '9500' },
      { key: 'deposit', label: 'Refundable deposit (Rs.)', type: 'number', placeholder: '15000' },
      { key: 'includes', label: 'Fee includes', placeholder: 'e.g. Food (3 meals), Wi-Fi, electricity, housekeeping' },
      { key: 'start', label: 'Start date', type: 'date' },
      { key: 'months', label: 'Duration (months, up to 11)', type: 'number', placeholder: '11', max: 11 },
      { key: 'notice', label: 'Notice period (days)', type: 'number', placeholder: '30' },
      { key: 'city', label: 'City for any legal dispute', placeholder: 'e.g. Bengaluru' },
    ],
    defaults: { months: '11', notice: '30' },
    title: (v) => `PG Stay - ${v.residentName}, ${v.room}`,
    endDate: (v) => addMonths(v.start, Math.min(11, Number(v.months) || 11)),
    build: (v) => ({
      title: 'Leave and Licence Agreement (PG / Room Stay)',
      parties: [
        { role: 'Licensor (owner)', name: v.ownerName },
        { role: 'Licensee (resident)', name: v.residentName },
      ],
      intro: `This agreement is made on ${longDate(todayISO())} between ${v.ownerName} ("Licensor") and ${v.residentName} ("Licensee") for ${v.room} at ${v.address}.`,
      clauses: [
        { heading: 'Licence, not tenancy', text: 'The Licensor allows the Licensee to stay in the room as a licensee only. This agreement does not create a tenancy or give the Licensee any ownership interest in the property.' },
        { heading: 'Period', text: `The stay starts on ${longDate(v.start)} and lasts ${Math.min(11, Number(v.months) || 11)} month(s), unless ended earlier under this agreement.` },
        { heading: 'Monthly fee', text: `The Licensee will pay ${money(v.rent)} per month, by the 5th of each month. The fee includes: ${v.includes || 'only the room'}.` },
        { heading: 'Deposit', text: `The Licensee has paid a refundable deposit of ${money(v.deposit)}. The Licensor will refund it within 15 days of the Licensee leaving, minus any unpaid fees or the cost of damage beyond normal wear and tear, with a written list of deductions.` },
        { heading: 'House rules', text: 'The Licensee will follow the reasonable house rules shared in writing, keep the room in good condition, and not sublet it or let others stay without the Licensor\'s consent.' },
        { heading: 'Ending the stay', text: `Either party may end this agreement with ${v.notice} days' written notice. A message on WhatsApp or email counts as written notice.` },
        { heading: 'Entry and repairs', text: 'The Licensor may enter the room for repairs or inspection with reasonable prior notice, except in emergencies.' },
        { heading: 'Law and disputes', text: `This agreement is governed by the laws of India, and the courts at ${v.city} will have jurisdiction.` },
      ],
    }),
  },
]

export function templateById(id) {
  return TEMPLATES.find(t => t.id === id)
}

export function emptyValues(template) {
  return Object.fromEntries(template.fields.map(f => [f.key, template.defaults?.[f.key] ?? '']))
}

// Returns an error message for the first invalid field, or null when the form is complete.
export function validateValues(template, values) {
  for (const f of template.fields) {
    const v = String(values[f.key] ?? '').trim()
    const needed = !f.optional || (f.key === 'instalment' && values.repayment === 'monthly')
    if (needed && !v) return `Please fill in "${f.label}".`
    if (v && f.type === 'number' && (!Number.isFinite(Number(v)) || Number(v) < 0)) return `"${f.label}" must be a number.`
    if (v && f.max && Number(v) > f.max) return `"${f.label}" can be at most ${f.max}.`
    // The PDF font covers English letters, numbers and common punctuation
    if (/[^\x20-\x7E\n\r\t\u2018\u2019\u201C\u201D\u2013\u2014]/.test(v)) {
      return `"${f.label}" has characters the PDF can't print yet. Please type it in English letters.`
    }
  }
  return null
}
