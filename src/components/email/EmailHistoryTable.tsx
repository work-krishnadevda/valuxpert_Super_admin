import type { ApiEmailHistoryItem, EmailHistoryStatus } from '../../types';
import {
  formatDateTime,
  historyCaseId,
  historyError,
  historyFrom,
  historyProcessingTime,
  historyReceivedAt,
} from '../../utils/emailMailbox';
import { EmailStatusBadge } from './EmailStatusBadge';

type EmailHistoryTableProps = {
  items: ApiEmailHistoryItem[];
  loading?: boolean;
  emptyMessage?: string;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
};

const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'All statuses' },
  { value: 'processed', label: 'Processed' },
  { value: 'duplicate', label: 'Duplicate' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'failed', label: 'Failed' },
  { value: 'unparsed', label: 'Unparsed' },
];

export function EmailHistoryTable({
  items,
  loading = false,
  emptyMessage = 'No email processing history yet.',
  statusFilter,
  onStatusFilterChange,
  page,
  totalPages,
  total,
  onPageChange,
}: EmailHistoryTableProps) {
  return (
    <section className="rounded-3xl border-2 border-pine/10 bg-butter-light p-5 md:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-black text-pine">Processing History</h2>
          <p className="text-sm font-bold text-pine/55">{total} records</p>
        </div>
        <select
          value={statusFilter}
          onChange={(event) => onStatusFilterChange(event.target.value)}
          className="rounded-xl border-2 border-pine/15 bg-butter px-3 py-2 text-sm font-bold text-pine outline-none focus:border-pine"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value || 'all'} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-pine/10 bg-butter">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-pine/10 bg-pine/5 text-xs font-black uppercase tracking-wider text-pine/55">
            <tr>
              <th className="px-4 py-3">Received At</th>
              <th className="px-4 py-3">From</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Case ID</th>
              <th className="px-4 py-3">Error</th>
              <th className="px-4 py-3">Processing Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-pine/5">
            {loading ? (
              Array.from({ length: 5 }).map((_, index) => (
                <tr key={index} className="animate-pulse">
                  {Array.from({ length: 7 }).map((__, cell) => (
                    <td key={cell} className="px-4 py-4">
                      <div className="h-4 w-24 rounded bg-pine/10" />
                    </td>
                  ))}
                </tr>
              ))
            ) : items.length ? (
              items.map((item, index) => (
                <tr key={item._id || `${historyReceivedAt(item)}-${index}`} className="align-top">
                  <td className="px-4 py-3 font-bold text-pine whitespace-nowrap">
                    {formatDateTime(historyReceivedAt(item))}
                  </td>
                  <td className="px-4 py-3 font-bold text-pine/80 break-all">{historyFrom(item)}</td>
                  <td className="px-4 py-3 font-bold text-pine max-w-[220px]">
                    <span className="line-clamp-2">{item.subject || '-'}</span>
                  </td>
                  <td className="px-4 py-3">
                    <EmailStatusBadge status={item.status as EmailHistoryStatus} />
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-bold text-pine/70">{historyCaseId(item)}</td>
                  <td className="px-4 py-3 text-xs font-bold text-red-700 max-w-[180px]">
                    <span className="line-clamp-2">{historyError(item)}</span>
                  </td>
                  <td className="px-4 py-3 font-bold text-pine/70 whitespace-nowrap">
                    {historyProcessingTime(item)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center font-bold text-pine/50">
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-bold text-pine/50">
          Page {page} of {Math.max(totalPages, 1)}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => onPageChange(page - 1)}
            className="rounded-full border-2 border-pine/15 px-4 py-2 text-xs font-black text-pine disabled:opacity-40 hover:bg-pine/5"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => onPageChange(page + 1)}
            className="rounded-full border-2 border-pine/15 px-4 py-2 text-xs font-black text-pine disabled:opacity-40 hover:bg-pine/5"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
