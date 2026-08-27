import { useEffect, useState } from 'react';
import { Mail, RefreshCw, Unplug, Eye, Zap } from 'lucide-react';
import { toast } from 'react-toastify';
import type { ApiEmailMailbox } from '../types';
import { superAdminApi } from '../services/superAdminApi';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmailStatusBadge } from '../components/email/EmailStatusBadge';
import {
  formatDateTime,
  getLastError,
  getLastSync,
  getMailboxCompanyId,
  getMailboxCompanyName,
  getMailboxEmail,
  getMailboxProvider,
  getMailboxStatus,
  maskEmail,
  normalizeMailboxes,
} from '../utils/emailMailbox';

type EmailMailboxesViewProps = {
  onNavigate: (view: string) => void;
};

type PendingAction = {
  type: 'disconnect' | 'test' | 'sync';
  mailbox: ApiEmailMailbox;
};

export function EmailMailboxesView({ onNavigate }: EmailMailboxesViewProps) {
  const [mailboxes, setMailboxes] = useState<ApiEmailMailbox[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [busyKey, setBusyKey] = useState('');

  const loadMailboxes = async () => {
    setLoading(true);
    setError('');
    try {
      const payload = await superAdminApi.emailMailboxes();
      setMailboxes(normalizeMailboxes(payload));
    } catch (err: any) {
      setError(err?.message || 'Unable to load mailboxes.');
      setMailboxes([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMailboxes();
  }, []);

  const runAction = async (type: 'test' | 'sync' | 'disconnect', mailbox: ApiEmailMailbox) => {
    const companyId = getMailboxCompanyId(mailbox);
    const email = getMailboxEmail(mailbox);
    if (!companyId) {
      toast.error('Company id missing for this mailbox.');
      return;
    }

    const key = `${type}:${companyId}:${email}`;
    setBusyKey(key);
    setActionLoading(true);
    try {
      if (type === 'test') {
        const result = await superAdminApi.testCompanyEmail(companyId, email ? { email } : {});
        const ok = result?.ok ?? result?.success ?? result?.connected ?? true;
        toast.success(ok ? 'Connection test succeeded.' : 'Connection test completed.');
      } else if (type === 'sync') {
        await superAdminApi.syncCompanyEmail(companyId, email ? { email } : {});
        toast.success('Sync started.');
      } else {
        await superAdminApi.disconnectCompanyEmail(companyId, email ? { email } : {});
        toast.success('Mailbox disconnected.');
      }
      await loadMailboxes();
    } catch (err: any) {
      toast.error(err?.message || `Unable to ${type} mailbox.`);
    } finally {
      setBusyKey('');
      setActionLoading(false);
      setPending(null);
    }
  };

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.22em] text-pine/45">Email Automation</p>
          <h1 className="mt-1 text-3xl md:text-4xl font-black tracking-tight text-pine">Email Mailboxes</h1>
          <p className="mt-2 max-w-2xl text-sm font-bold text-pine/60">
            Connect and monitor bank email mailboxes across all tenant companies.
          </p>
        </div>
        <button
          type="button"
          onClick={loadMailboxes}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-pine/15 bg-butter-light px-4 py-2 text-sm font-black text-pine hover:bg-pine/5 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 px-5 py-4 font-bold text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-3xl border-2 border-pine/10 bg-butter-light overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-pine/10 bg-pine/5 text-xs font-black uppercase tracking-wider text-pine/55">
              <tr>
                <th className="px-4 md:px-6 py-4">Company</th>
                <th className="px-4 md:px-6 py-4">Tenant ID</th>
                <th className="px-4 md:px-6 py-4">Email</th>
                <th className="px-4 md:px-6 py-4">Provider</th>
                <th className="px-4 md:px-6 py-4">Status</th>
                <th className="px-4 md:px-6 py-4">Last Sync</th>
                <th className="px-4 md:px-6 py-4">Last Error</th>
                <th className="px-4 md:px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pine/5 bg-butter">
              {loading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <tr key={index} className="animate-pulse">
                    {Array.from({ length: 8 }).map((__, cell) => (
                      <td key={cell} className="px-4 md:px-6 py-5">
                        <div className="h-4 w-24 rounded bg-pine/10" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : mailboxes.length ? (
                mailboxes.map((mailbox, index) => {
                  const companyId = getMailboxCompanyId(mailbox);
                  const email = getMailboxEmail(mailbox);
                  const status = getMailboxStatus(mailbox);
                  const lastError = getLastError(mailbox);
                  const rowKey = mailbox._id || `${companyId}-${email}-${index}`;

                  return (
                    <tr key={rowKey} className="align-top">
                      <td className="px-4 md:px-6 py-4">
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pine text-butter">
                            <Mail size={18} />
                          </div>
                          <div>
                            <p className="font-black text-pine">{getMailboxCompanyName(mailbox)}</p>
                            <p className="text-xs font-bold text-pine/45 font-mono">{companyId || '-'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 md:px-6 py-4 font-mono text-xs font-bold text-pine/70">
                        {mailbox.tenant_id || '-'}
                      </td>
                      <td className="px-4 md:px-6 py-4 font-bold text-pine">{maskEmail(email)}</td>
                      <td className="px-4 md:px-6 py-4 font-black uppercase text-pine/70">
                        {getMailboxProvider(mailbox)}
                      </td>
                      <td className="px-4 md:px-6 py-4">
                        <EmailStatusBadge status={status} />
                      </td>
                      <td className="px-4 md:px-6 py-4 font-bold text-pine/70 whitespace-nowrap">
                        {formatDateTime(getLastSync(mailbox))}
                      </td>
                      <td className="px-4 md:px-6 py-4 max-w-[200px]">
                        {lastError ? (
                          <p className="text-xs font-bold text-red-700 line-clamp-2">{lastError}</p>
                        ) : (
                          <span className="text-pine/40 font-bold">-</span>
                        )}
                      </td>
                      <td className="px-4 md:px-6 py-4">
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onNavigate(`company-email:${companyId}`)}
                            disabled={!companyId}
                            className="inline-flex items-center gap-1 rounded-full border border-pine/15 px-3 py-1.5 text-xs font-black text-pine hover:bg-pine/5 disabled:opacity-40"
                          >
                            <Eye size={14} /> View
                          </button>
                          <button
                            type="button"
                            disabled={!companyId || busyKey.startsWith(`test:${companyId}`)}
                            onClick={() => runAction('test', mailbox)}
                            className="inline-flex items-center gap-1 rounded-full border border-pine/15 px-3 py-1.5 text-xs font-black text-pine hover:bg-pine/5 disabled:opacity-40"
                          >
                            <Zap size={14} /> Test
                          </button>
                          <button
                            type="button"
                            disabled={!companyId || busyKey.startsWith(`sync:${companyId}`)}
                            onClick={() => runAction('sync', mailbox)}
                            className="inline-flex items-center gap-1 rounded-full border border-pine/15 px-3 py-1.5 text-xs font-black text-pine hover:bg-pine/5 disabled:opacity-40"
                          >
                            <RefreshCw size={14} /> Sync
                          </button>
                          <button
                            type="button"
                            disabled={!companyId || busyKey.startsWith(`disconnect:${companyId}`)}
                            onClick={() => setPending({ type: 'disconnect', mailbox })}
                            className="inline-flex items-center gap-1 rounded-full border border-red-200 px-3 py-1.5 text-xs font-black text-red-700 hover:bg-red-50 disabled:opacity-40"
                          >
                            <Unplug size={14} /> Disconnect
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center">
                    <p className="text-lg font-black text-pine/40">No mailboxes connected yet</p>
                    <p className="mt-2 text-sm font-bold text-pine/50">
                      Open a company email settings page to connect the first mailbox.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pending)}
        title="Disconnect mailbox?"
        message={`This will disconnect ${maskEmail(getMailboxEmail(pending?.mailbox || {}))} for ${getMailboxCompanyName(pending?.mailbox || {})}. Bank email automation will stop until reconnected.`}
        confirmLabel="Disconnect"
        danger
        loading={actionLoading}
        onCancel={() => {
          if (!actionLoading) setPending(null);
        }}
        onConfirm={() => {
          if (pending) runAction('disconnect', pending.mailbox);
        }}
      />
    </div>
  );
}
