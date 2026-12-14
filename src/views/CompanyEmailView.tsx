import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { ArrowLeft, Mail, RefreshCw, Unplug, Zap } from 'lucide-react';
import { toast } from 'react-toastify';
import type { ApiCompany, ConnectEmailMailboxPayload, EmailProvider } from '../types';
import { superAdminApi } from '../services/superAdminApi';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmailStatusBadge } from '../components/email/EmailStatusBadge';
import { EmailHistoryTable } from '../components/email/EmailHistoryTable';
import {
  formatDateTime,
  getLastError,
  getLastSync,
  isValidEmail,
  maskEmail,
  normalizeEmailStatus,
  normalizeHistoryResponse,
  parseChipList,
} from '../utils/emailMailbox';

type CompanyEmailViewProps = {
  companyId: string;
  onBack: () => void;
  onNavigate?: (view: string) => void;
};

type FormState = {
  email: string;
  provider: EmailProvider;
  imapHost: string;
  imapPort: string;
  imapSecure: boolean;
  imapPassword: string;
  accessToken: string;
  refreshToken: string;
  tokenExpiry: string;
  allowedDomains: string;
  allowedSenders: string;
};

const emptyForm: FormState = {
  email: '',
  provider: 'imap',
  imapHost: 'imap.gmail.com',
  imapPort: '993',
  imapSecure: true,
  imapPassword: '',
  accessToken: '',
  refreshToken: '',
  tokenExpiry: '',
  allowedDomains: '',
  allowedSenders: '',
};

export function CompanyEmailView({ companyId, onBack, onNavigate }: CompanyEmailViewProps) {
  const [company, setCompany] = useState<ApiCompany | null>(null);
  const [status, setStatus] = useState(normalizeEmailStatus(null));
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [pageLoading, setPageLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState('');
  const [historyItems, setHistoryItems] = useState<any[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyStatus, setHistoryStatus] = useState('');
  const [pendingAction, setPendingAction] = useState<'connect' | 'test' | 'sync' | 'disconnect' | ''>('');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const connectedEmail = status.email || status.mailbox?.email || '';
  const connectionStatus = status.status || 'disconnected';
  const lastError = getLastError(status);

  const headerTitle = useMemo(
    () => company?.display_name || company?.name || 'Company Email',
    [company],
  );

  const loadCompanyAndStatus = async () => {
    setPageLoading(true);
    setError('');
    try {
      const [companyData, statusData] = await Promise.all([
        superAdminApi.company(companyId),
        superAdminApi.companyEmailStatus(companyId),
      ]);
      setCompany(companyData);
      const normalized = normalizeEmailStatus(statusData);
      setStatus(normalized);
      setForm((current) => ({
        ...current,
        email: normalized.email || current.email || '',
        provider: (normalized.provider as EmailProvider) || current.provider || 'imap',
        imapHost: normalized.mailbox?.imap_host || normalized.mailbox?.imapHost || current.imapHost,
        imapPort: String(normalized.mailbox?.imap_port || normalized.mailbox?.imapPort || current.imapPort),
        imapSecure:
          normalized.mailbox?.imap_secure ??
          normalized.mailbox?.imapSecure ??
          current.imapSecure,
        allowedDomains: (normalized.allowed_domains || []).join(', '),
        allowedSenders: (normalized.allowed_senders || []).join(', '),
        // Never hydrate secrets after save
        imapPassword: '',
        accessToken: '',
        refreshToken: '',
        tokenExpiry: '',
      }));
    } catch (err: any) {
      setError(err?.message || 'Unable to load company email settings.');
    } finally {
      setPageLoading(false);
    }
  };

  const loadHistory = async (page = historyPage, statusFilter = historyStatus) => {
    setHistoryLoading(true);
    try {
      const payload = await superAdminApi.companyEmailHistory(companyId, {
        page,
        limit: 20,
        status: statusFilter || undefined,
      });
      const normalized = normalizeHistoryResponse(payload);
      setHistoryItems(normalized.items);
      setHistoryPage(normalized.page);
      setHistoryTotal(normalized.total);
      setHistoryTotalPages(normalized.totalPages);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load email history.');
      setHistoryItems([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    loadCompanyAndStatus();
  }, [companyId]);

  useEffect(() => {
    loadHistory(1, historyStatus);
  }, [companyId, historyStatus]);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFormErrors((current) => {
      const next = { ...current };
      delete next[key];
      // Either allow-list field satisfies the rule, so clear both messages together
      if (key === 'allowedDomains' || key === 'allowedSenders') {
        delete next.allowedDomains;
        delete next.allowedSenders;
      }
      return next;
    });
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!form.email.trim()) next.email = 'Email is required.';
    else if (!isValidEmail(form.email)) next.email = 'Enter a valid email address.';
    if (!form.provider) next.provider = 'Provider is required.';

    if (form.provider === 'imap') {
      if (!form.imapHost.trim()) next.imapHost = 'IMAP host is required.';
      if (!form.imapPort.trim() || Number.isNaN(Number(form.imapPort))) next.imapPort = 'Valid IMAP port is required.';
      if (!form.imapPassword.trim()) next.imapPassword = 'IMAP password / app password is required.';
    }

    if (form.provider === 'gmail') {
      if (!form.accessToken.trim() && !form.refreshToken.trim()) {
        next.accessToken = 'Access token or refresh token is required.';
        next.refreshToken = 'Access token or refresh token is required.';
      }
    }

    setFormErrors(next);
    return Object.keys(next).length === 0;
  };

  const buildConnectPayload = (): ConnectEmailMailboxPayload => {
    const payload: ConnectEmailMailboxPayload = {
      email: form.email.trim(),
      provider: form.provider,
      allowedDomains: parseChipList(form.allowedDomains),
      allowedSenders: parseChipList(form.allowedSenders),
    };

    if (form.provider === 'imap') {
      payload.imapHost = form.imapHost.trim();
      payload.imapPort = Number(form.imapPort);
      payload.imapSecure = Boolean(form.imapSecure);
      payload.imapPassword = form.imapPassword;
    } else {
      if (form.accessToken.trim()) payload.accessToken = form.accessToken.trim();
      if (form.refreshToken.trim()) payload.refreshToken = form.refreshToken.trim();
      if (form.tokenExpiry.trim()) payload.tokenExpiry = new Date(form.tokenExpiry).toISOString();
    }

    return payload;
  };

  const handleConnect = async (event: FormEvent) => {
    event.preventDefault();
    if (!validate()) return;

    setPendingAction('connect');
    try {
      await superAdminApi.connectCompanyEmail(companyId, buildConnectPayload());
      toast.success('Mailbox connected successfully.');
      setForm((current) => ({
        ...current,
        imapPassword: '',
        accessToken: '',
        refreshToken: '',
        tokenExpiry: '',
      }));
      await loadCompanyAndStatus();
      await loadHistory(1, historyStatus);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to connect mailbox.');
    } finally {
      setPendingAction('');
    }
  };

  const handleTest = async () => {
    setPendingAction('test');
    try {
      const result = await superAdminApi.testCompanyEmail(
        companyId,
        connectedEmail || form.email ? { email: connectedEmail || form.email.trim() } : {},
      );
      const ok = result?.ok ?? result?.success ?? result?.connected ?? true;
      toast.success(ok ? 'Connection test succeeded.' : 'Connection test completed.');
      await loadCompanyAndStatus();
    } catch (err: any) {
      toast.error(err?.message || 'Connection test failed.');
    } finally {
      setPendingAction('');
    }
  };

  const handleSync = async () => {
    setPendingAction('sync');
    try {
      await superAdminApi.syncCompanyEmail(
        companyId,
        connectedEmail || form.email ? { email: connectedEmail || form.email.trim() } : {},
      );
      toast.success('Sync started.');
      await loadCompanyAndStatus();
      await loadHistory(historyPage, historyStatus);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to sync mailbox.');
    } finally {
      setPendingAction('');
    }
  };

  const handleDisconnect = async () => {
    setPendingAction('disconnect');
    try {
      await superAdminApi.disconnectCompanyEmail(
        companyId,
        connectedEmail ? { email: connectedEmail } : {},
      );
      toast.success('Mailbox disconnected.');
      setConfirmDisconnect(false);
      await loadCompanyAndStatus();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to disconnect mailbox.');
    } finally {
      setPendingAction('');
    }
  };

  if (pageLoading) {
    return (
      <div className="rounded-[2rem] border-2 border-pine/10 bg-butter-light p-8 text-center font-black text-pine/60">
        Loading company email settings...
      </div>
    );
  }

  if (error && !company) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-full border-2 border-pine/10 px-4 py-2 font-black text-pine hover:bg-pine/5"
        >
          <ArrowLeft size={18} /> Back
        </button>
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 px-5 py-4 font-bold text-red-700">{error}</div>
      </div>
    );
  }

  const busy = Boolean(pendingAction);

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-full border-2 border-pine/10 px-4 py-2 text-sm font-black text-pine hover:bg-pine/5"
            >
              <ArrowLeft size={18} /> Back
            </button>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate(`tenant-detail:${companyId}`)}
                className="inline-flex items-center gap-2 rounded-full border-2 border-pine/10 px-4 py-2 text-sm font-black text-pine hover:bg-pine/5"
              >
                Company details
              </button>
            )}
          </div>
          <p className="text-xs font-black uppercase tracking-[0.22em] text-pine/45">Company Email Settings</p>
          <h1 className="mt-1 text-3xl md:text-4xl font-black tracking-tight text-pine">{headerTitle}</h1>
          <div className="mt-2 space-y-1 text-sm font-bold text-pine/60">
            <p>
              Company ID: <span className="font-mono text-pine">{companyId}</span>
            </p>
            <p>
              Tenant ID: <span className="font-mono text-pine">{company?.tenant_id || '-'}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <EmailStatusBadge status={connectionStatus} />
          <p className="text-sm font-bold text-pine/60">
            {connectedEmail ? maskEmail(connectedEmail) : 'No mailbox connected'}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 px-5 py-4 font-bold text-red-700">{error}</div>
      )}

      <section className="rounded-3xl border-2 border-pine/10 bg-butter-light p-5 md:p-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-pine text-butter">
            <Mail size={20} />
          </div>
          <div>
            <h2 className="text-xl font-black text-pine">Connect Mailbox</h2>
            <p className="text-sm font-bold text-pine/55">
              Credentials are write-only. Tokens and passwords are never shown after save.
            </p>
          </div>
        </div>

        <form onSubmit={handleConnect} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field
              label="Email *"
              error={formErrors.email}
            >
              <input
                type="email"
                value={form.email}
                onChange={(event) => updateField('email', event.target.value)}
                className={inputClass(formErrors.email)}
                placeholder="company-mailbox@gmail.com"
                autoComplete="off"
              />
            </Field>

            <Field label="Provider *" error={formErrors.provider}>
              <div className="flex gap-2">
                {(['imap', 'gmail'] as EmailProvider[]).map((provider) => (
                  <button
                    key={provider}
                    type="button"
                    onClick={() => updateField('provider', provider)}
                    className={`flex-1 rounded-xl border-2 px-3 py-2.5 text-sm font-black uppercase transition-colors ${
                      form.provider === provider
                        ? 'border-pine bg-pine text-butter'
                        : 'border-pine/15 bg-butter text-pine hover:bg-pine/5'
                    }`}
                  >
                    {provider}
                  </button>
                ))}
              </div>
            </Field>
          </div>

          {form.provider === 'imap' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="IMAP Host" error={formErrors.imapHost}>
                <input
                  value={form.imapHost}
                  onChange={(event) => updateField('imapHost', event.target.value)}
                  className={inputClass(formErrors.imapHost)}
                  placeholder="imap.gmail.com"
                />
              </Field>
              <Field label="IMAP Port" error={formErrors.imapPort}>
                <input
                  value={form.imapPort}
                  onChange={(event) => updateField('imapPort', event.target.value)}
                  className={inputClass(formErrors.imapPort)}
                  placeholder="993"
                  inputMode="numeric"
                />
              </Field>
              <Field label="IMAP Secure">
                <label className="flex items-center gap-3 rounded-xl border-2 border-pine/15 bg-butter px-4 py-3 font-bold text-pine">
                  <input
                    type="checkbox"
                    checked={form.imapSecure}
                    onChange={(event) => updateField('imapSecure', event.target.checked)}
                    className="h-4 w-4 accent-pine"
                  />
                  Use TLS / SSL
                </label>
              </Field>
              <Field label="IMAP Password / App Password *" error={formErrors.imapPassword}>
                <input
                  type="password"
                  value={form.imapPassword}
                  onChange={(event) => updateField('imapPassword', event.target.value)}
                  className={inputClass(formErrors.imapPassword)}
                  placeholder="••••••••••••"
                  autoComplete="new-password"
                />
              </Field>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Access Token" error={formErrors.accessToken}>
                <input
                  type="password"
                  value={form.accessToken}
                  onChange={(event) => updateField('accessToken', event.target.value)}
                  className={inputClass(formErrors.accessToken)}
                  placeholder="Paste access token"
                  autoComplete="off"
                />
              </Field>
              <Field label="Refresh Token" error={formErrors.refreshToken}>
                <input
                  type="password"
                  value={form.refreshToken}
                  onChange={(event) => updateField('refreshToken', event.target.value)}
                  className={inputClass(formErrors.refreshToken)}
                  placeholder="Paste refresh token"
                  autoComplete="off"
                />
              </Field>
              <Field label="Token Expiry">
                <input
                  type="datetime-local"
                  value={form.tokenExpiry}
                  onChange={(event) => updateField('tokenExpiry', event.target.value)}
                  className={inputClass()}
                />
              </Field>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field
              label="Allowed Domains (optional, not used)"
              hint="Every domain is read. A case is created only when the mail has case details."
              error={formErrors.allowedDomains}
            >
              <input
                value={form.allowedDomains}
                onChange={(event) => updateField('allowedDomains', event.target.value)}
                className={inputClass(formErrors.allowedDomains)}
                placeholder="hdfcbank.com, sbi.co.in"
              />
            </Field>
            <Field
              label="Allowed Senders"
              hint="Optional. Sender addresses are not used to block mail."
              error={formErrors.allowedSenders}
            >
              <input
                value={form.allowedSenders}
                onChange={(event) => updateField('allowedSenders', event.target.value)}
                className={inputClass(formErrors.allowedSenders)}
                placeholder="alerts@bank.com"
              />
            </Field>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-full bg-pine px-5 py-2.5 text-sm font-black text-butter disabled:opacity-50"
            >
              {pendingAction === 'connect' ? 'Saving...' : 'Connect / Save'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleTest}
              className="inline-flex items-center gap-2 rounded-full border-2 border-pine/15 px-5 py-2.5 text-sm font-black text-pine hover:bg-pine/5 disabled:opacity-50"
            >
              <Zap size={16} />
              {pendingAction === 'test' ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleSync}
              className="inline-flex items-center gap-2 rounded-full border-2 border-pine/15 px-5 py-2.5 text-sm font-black text-pine hover:bg-pine/5 disabled:opacity-50"
            >
              <RefreshCw size={16} />
              {pendingAction === 'sync' ? 'Syncing...' : 'Sync Now'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmDisconnect(true)}
              className="inline-flex items-center gap-2 rounded-full border-2 border-red-200 px-5 py-2.5 text-sm font-black text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              <Unplug size={16} />
              Disconnect
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-3xl border-2 border-pine/10 bg-butter-light p-5 md:p-6">
        <h2 className="text-xl font-black text-pine mb-4">Connection Status</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <InfoTile label="Email" value={maskEmail(connectedEmail)} />
          <InfoTile label="Provider" value={String(status.provider || status.mailbox?.provider || '-').toUpperCase()} />
          <InfoTile label="Status" value={String(connectionStatus)} />
          <InfoTile label="Last Sync" value={formatDateTime(getLastSync(status))} />
          <InfoTile
            label="Allowed Domains"
            value={(status.allowed_domains || []).join(', ') || '-'}
          />
          <InfoTile
            label="Allowed Senders"
            value={(status.allowed_senders || []).join(', ') || '-'}
          />
        </div>
        {connectionStatus === 'error' || lastError ? (
          <div className="mt-4 rounded-2xl border-2 border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
            {lastError || 'Mailbox reported an error status.'}
          </div>
        ) : null}
      </section>

      <EmailHistoryTable
        items={historyItems}
        loading={historyLoading}
        statusFilter={historyStatus}
        onStatusFilterChange={(value) => {
          setHistoryStatus(value);
          setHistoryPage(1);
        }}
        page={historyPage}
        totalPages={historyTotalPages}
        total={historyTotal}
        onPageChange={(page) => loadHistory(page, historyStatus)}
      />

      <ConfirmDialog
        open={confirmDisconnect}
        title="Disconnect mailbox?"
        message={`Disconnect ${maskEmail(connectedEmail || form.email)} for this company? Email automation will stop until reconnected.`}
        confirmLabel="Disconnect"
        danger
        loading={pendingAction === 'disconnect'}
        onCancel={() => {
          if (pendingAction !== 'disconnect') setConfirmDisconnect(false);
        }}
        onConfirm={handleDisconnect}
      />
    </div>
  );
}

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-black uppercase tracking-wider text-pine/50">{label}</span>
      {children}
      {hint && !error ? <span className="block text-xs font-bold text-pine/45">{hint}</span> : null}
      {error ? <span className="block text-xs font-bold text-red-600">{error}</span> : null}
    </label>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-pine/10 bg-butter px-4 py-3">
      <p className="text-xs font-black uppercase tracking-wider text-pine/45">{label}</p>
      <p className="mt-1 break-words font-bold text-pine">{value}</p>
    </div>
  );
}

function inputClass(error?: string) {
  return `w-full rounded-xl border-2 bg-butter px-4 py-3 text-sm font-bold text-pine outline-none focus:border-pine ${
    error ? 'border-red-300' : 'border-pine/15'
  }`;
}
