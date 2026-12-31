import { StackrAlert } from '../types/bitcoin';

/** Returns only alerts whose ID has not been marked as read/dismissed. */
export function getUnreadAlerts(
  alerts: StackrAlert[],
  dismissedAlertIds?: string[]
): StackrAlert[] {
  if (!dismissedAlertIds || dismissedAlertIds.length === 0) return alerts;
  const dismissed = new Set(dismissedAlertIds);
  return alerts.filter((alert) => !dismissed.has(alert.id));
}

/** Adds one or more alert IDs to the persisted dismissed list without duplicates. */
export function dismissAlertIds(current: string[] | undefined, idsToDismiss: string[]): string[] {
  const next = new Set(current || []);
  for (const id of idsToDismiss) {
    const clean = id.trim();
    if (clean) next.add(clean);
  }
  return Array.from(next);
}

/** Counts unread alerts of a specific kind (e.g., 'bucket', 'realization', 'fiscal'). */
export function countUnreadAlertsByKind(
  unreadAlerts: StackrAlert[],
  kind: StackrAlert['kind']
): number {
  let count = 0;
  for (const alert of unreadAlerts) {
    if (alert.kind === kind) count++;
  }
  return count;
}
