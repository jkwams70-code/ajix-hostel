export function openSubscriptionModalForHostel(hostelId?: string) {
  if (typeof window === 'undefined') return;
  const ev = new CustomEvent('ajix:open-subscription-modal', { detail: { hostelId } });
  window.dispatchEvent(ev as Event);
}
