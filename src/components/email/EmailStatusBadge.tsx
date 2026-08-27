import { cn } from '../../utils';
import type { EmailMailboxStatus } from '../../types';

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  connected: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  error: 'bg-red-100 text-red-700 border-red-200',
  disconnected: 'bg-pine/10 text-pine/70 border-pine/15',
};

type EmailStatusBadgeProps = {
  status?: EmailMailboxStatus | null;
  className?: string;
};

export function EmailStatusBadge({ status, className }: EmailStatusBadgeProps) {
  const normalized = String(status || 'disconnected').toLowerCase();
  const styles = STATUS_STYLES[normalized] || 'bg-pine/10 text-pine/70 border-pine/15';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-3 py-1 text-xs font-black uppercase tracking-wide',
        styles,
        className,
      )}
    >
      {normalized}
    </span>
  );
}
