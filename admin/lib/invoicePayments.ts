// What to keep when the amount paid on an invoice changes. amount_paid_cents is what
// has been paid so far, paid_before_cents what had been paid before the latest payment,
// and paid_on the day of that payment, so Analytics counts the money on the right day.
export interface PaymentState { amount_paid_cents: number; paid_before_cents: number | null; paid_on: string | null }

export function nextPayment(now: PaymentState, paidCents: number, totalCents: number, day: string): PaymentState {
  const { amount_paid_cents: before, paid_before_cents, paid_on } = now;
  if (paidCents > before) {
    // A second payment on the same day counts with the first.
    const sameDay = paid_on === day && paid_before_cents !== null;
    return { amount_paid_cents: paidCents, paid_before_cents: sameDay ? paid_before_cents : before, paid_on: day };
  }
  if (paidCents < before) {
    // A correction: keep the latest payment's day only if some of it is still there.
    const kept = paid_on !== null && paid_before_cents !== null && paidCents > paid_before_cents;
    if (kept) return { amount_paid_cents: paidCents, paid_before_cents, paid_on };
    return paidCents >= totalCents ? { amount_paid_cents: paidCents, paid_before_cents: paidCents, paid_on: day } : { amount_paid_cents: paidCents, paid_before_cents: null, paid_on: null };
  }
  // Nothing new was paid, but a lower total can still make it paid in full.
  if (paidCents >= totalCents && !paid_on) return { amount_paid_cents: paidCents, paid_before_cents: paidCents, paid_on: day };
  return { amount_paid_cents: paidCents, paid_before_cents, paid_on };
}
