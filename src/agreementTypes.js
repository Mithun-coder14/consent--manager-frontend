// One list of agreement types for every screen. `id` is what gets stored on-chain.
export const AGREEMENT_TYPES = [
  { id: 'freelance', label: 'Freelance project', icon: 'laptop', hint: 'Scope, fee and deadline' },
  { id: 'nda', label: 'NDA', icon: 'lock', hint: 'Keep shared information private' },
  { id: 'loan', label: 'Loan between people', icon: 'rupee', hint: 'Money lent, with repayment terms' },
  { id: 'pg', label: 'PG or room stay', icon: 'bed', hint: 'Leave and licence for a room' },
  { id: 'service', label: 'Service or vendor', icon: 'briefcase', hint: 'Work between two businesses' },
  { id: 'partnership', label: 'Partnership', icon: 'handshake', hint: 'Co-founders and partners' },
  { id: 'employment', label: 'Employment', icon: 'user', hint: 'Offer letters and contracts' },
  { id: 'rental', label: 'Rental', icon: 'home', hint: 'Home or shop rental' },
  { id: 'lease', label: 'Lease', icon: 'key', hint: 'Longer property lease' },
  { id: 'insurance', label: 'Insurance policy', icon: 'umbrella', hint: 'Keep a policy on record' },
  { id: 'tandc', label: 'Terms or privacy policy', icon: 'clipboard', hint: 'Record consent to terms' },
]

export const typeInfo = (id) =>
  AGREEMENT_TYPES.find(t => t.id === id) || { id, label: id || 'Agreement', icon: 'file' }

export const STATUS = {
  0: { label: 'Draft', badge: 'badge-grey' },
  1: { label: 'Awaiting signatures', badge: 'badge-amber' },
  2: { label: 'Signed by both', badge: 'badge-green' },
  3: { label: 'Expired', badge: 'badge-grey' },
  4: { label: 'Declined', badge: 'badge-red' },
  5: { label: 'Cancelled', badge: 'badge-red' },
}

export const formatDate = (unixSeconds) =>
  new Date(Number(unixSeconds) * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
