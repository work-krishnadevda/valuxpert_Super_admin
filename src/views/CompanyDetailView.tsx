import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, Building2, CreditCard, Mail, ShieldCheck, Users } from 'lucide-react';
import type { ApiAuditLog, ApiCompany, ApiFeature, CompanyBillingSummary } from '../types';
import { superAdminApi } from '../services/superAdminApi';
import { ProvisioningSteps, TENANT_STATUS_STYLES } from '../components/ProvisioningSteps';

type CompanyDetailViewProps = {
  companyId: string;
  onBack: () => void;
  onNavigate?: (view: string) => void;
};

type CompanyViewDetails = {
  company: ApiCompany;
  employeeCount: number;
  activeUsers: number;
  inactiveUsers: number;
  auditLogs: ApiAuditLog[];
  billing: CompanyBillingSummary | null;
};

export function CompanyDetailView({ companyId, onBack, onNavigate }: CompanyDetailViewProps) {
  const [details, setDetails] = useState<CompanyViewDetails | null>(null);
  const [features, setFeatures] = useState<ApiFeature[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadDetails();
  }, [companyId]);

  const featureLabelByKey = useMemo(
    () => new Map(features.map((feature) => [feature.key, feature.name])),
    [features],
  );

  const credentialAuditLogs = useMemo(
    () =>
      (details?.auditLogs || [])
        .map((log) => ({ log, messages: getCredentialChangeMessages(log) }))
        .filter((item) => item.messages.length > 0),
    [details],
  );

  const loadDetails = async () => {
    setLoading(true);
    setError('');
    try {
      const company = await superAdminApi.company(companyId);
      // Users / billing live in the company's own database, which only exists
      // once setup is complete. Load them for live companies only.
      const live = company?.status === 'active' || company?.status === 'suspended';
      const settled = await Promise.allSettled([
        live ? superAdminApi.companyUsers(companyId, { page: 1, count: 1 }) : Promise.resolve(null),
        superAdminApi.companyAuditLogs(companyId),
        superAdminApi.features(),
        live ? superAdminApi.companyBilling(companyId) : Promise.resolve(null),
      ]);
      const value = (i: number) => (settled[i].status === 'fulfilled' ? (settled[i] as any).value : null);
      const [usersData, auditLogs, featureList, billing] = [value(0), value(1), value(2), value(3)];

      setDetails({
        company,
        employeeCount: usersData?.totalUsers || 0,
        activeUsers: usersData?.activeUsers || 0,
        inactiveUsers: usersData?.inactiveUsers || 0,
        auditLogs: auditLogs || [],
        billing,
      });
      setFeatures(featureList || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load company details.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-[2rem] border-2 border-pine/10 bg-butter-light p-8 text-center font-black text-pine/60">
        Loading company details...
      </div>
    );
  }

  if (error || !details) {
    return (
      <div className="space-y-4">
        <button onClick={onBack} className="inline-flex items-center gap-2 rounded-full border-2 border-pine/10 px-4 py-2 font-black text-pine hover:bg-pine/5">
          <ArrowLeft size={18} /> Back to tenants
        </button>
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 px-5 py-4 font-bold text-red-700">
          {error || 'Company not found.'}
        </div>
      </div>
    );
  }

  const { company } = details;
  const billing = details.billing;

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <button onClick={onBack} className="mb-4 inline-flex items-center gap-2 rounded-full border-2 border-pine/10 px-4 py-2 text-sm font-black text-pine hover:bg-pine/5">
            <ArrowLeft size={18} /> Back to tenants
          </button>
          <p className="text-xs font-black uppercase tracking-[0.22em] text-pine/45">Company View</p>
          <h1 className="mt-1 text-3xl md:text-4xl font-black tracking-tight text-pine">
            {company.display_name || company.name}
          </h1>
          <p className="mt-1 font-mono text-sm font-bold text-pine/55">{company.tenant_id}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate(`company-email:${companyId}`)}
              className="inline-flex items-center gap-2 rounded-full border-2 border-pine/15 bg-butter-light px-4 py-2 text-sm font-black text-pine hover:bg-pine/5"
            >
              <Mail size={16} />
              Mailbox / Email
            </button>
          )}
          <span className={`rounded-full border px-4 py-2 text-sm font-black capitalize ${TENANT_STATUS_STYLES[company.status] || 'bg-pine text-butter'}`}>
            {company.status}
          </span>
        </div>
      </div>

      <SetupAccessPanel company={company} onChanged={loadDetails} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryCard icon={<Users size={22} />} label="Employees" value={details.employeeCount} helper={`Active ${details.activeUsers} / Inactive ${details.inactiveUsers}`} dark />
        <SummaryCard icon={<ShieldCheck size={22} />} label="Plan" value={company.subscription?.plan_name || '-'} helper={`Payment: ${company.subscription?.payment_status || '-'}`} />
        <SummaryCard icon={<Building2 size={22} />} label="Created" value={formatDateTime(company.created_at)} helper={`Updated: ${formatDateTime(company.updated_at)}`} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryCard icon={<CreditCard size={22} />} label="Total Amount" value={formatCurrency(billing?.totalAmount || 0)} helper={`${billing?.employeeCount || 0} employees x ${formatCurrency(billing?.pricePerEmployee || 0)} / month`} dark />
        <SummaryCard icon={<CreditCard size={22} />} label="Received Amount" value={formatCurrency(billing?.paidAmount || 0)} helper="total received" />
        <SummaryCard icon={<CreditCard size={22} />} label="Pending Amount" value={formatCurrency(billing?.pendingAmount || 0)} helper={`${billing?.billingDays || 0} billing days`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <DetailSection
          title="Company Information"
          items={[
            ['Company Name', company.name],
            ['Display Name', company.display_name],
            ['Description', company.description],
            ['Tenant ID', company.tenant_id],
            ['Created At', formatDateTime(company.created_at)],
            ['Last Updated', formatDateTime(company.updated_at)],
          ]}
        />

        <DetailSection
          title="Tenant Admin Information"
          items={[
            ['Admin Name', company.admin_contact?.name],
            ['Login Email', company.admin_contact?.email],
            ['Personal Email', company.admin_contact?.personal_email],
            ['Mobile Number', company.admin_contact?.mobile],
            ['Company Login URL', company.login_url || company.admin_contact?.login_url],
,
          ]}
        />
      </div>

      <section className="rounded-3xl border-2 border-pine/10 bg-butter-light p-5 md:p-6">
        <h2 className="text-xl font-black text-pine mb-4">Subscription, Limits & Features</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
          {[
            ['Max Users', company.limits?.max_users],
            ['Max Employees', company.limits?.max_employees],
            ['Storage MB', company.limits?.storage_mb],
            ['API Calls / Month', company.limits?.api_calls_per_month],
            ['Subscription Status', company.subscription?.status],
            ['Start Date', formatDateTime(company.subscription?.start_date)],
            ['Subscription End Date', formatDateTime(company.subscription?.renewal_date)],
          ].map(([label, value]) => (
            <InfoTile key={label} label={String(label)} value={formatValue(value as any)} />
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {(company.features || []).map((featureKey) => (
            <span key={featureKey} className="rounded-full bg-pine/10 px-3 py-1 text-xs font-black text-pine">
              {featureLabelByKey.get(featureKey) || featureKey}
            </span>
          ))}
          {!company.features?.length && <span className="text-sm font-bold text-pine/50">No features assigned.</span>}
        </div>
      </section>

      <section className="rounded-3xl border-2 border-pine/10 bg-butter-light p-5 md:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-black text-pine">Company Payment</h2>
            <p className="mt-1 text-sm font-bold text-pine/55">
              View full transaction history and add payments on the payment page.
            </p>
          </div>
          <button
            onClick={() => onNavigate?.(`tenant-payment:${companyId}`)}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-pine px-5 py-3 text-sm font-black text-butter hover:bg-pine/90"
          >
            <CreditCard size={18} /> Open Payment Page
          </button>
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-sm">
          <InfoTile label="Price / Employee" value={formatCurrency(billing?.pricePerEmployee || 0)} />
          <InfoTile label="Billing Days" value={formatValue(billing?.billingDays)} />
          <InfoTile label="Total" value={formatCurrency(billing?.totalAmount || 0)} />
          <InfoTile label="Pending" value={formatCurrency(billing?.pendingAmount || 0)} />
        </div>
      </section>

      <section className="rounded-3xl border-2 border-pine/10 bg-butter-light p-5 md:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-4">
          <h2 className="text-xl font-black text-pine">Admin Email / Password Change History</h2>
          <p className="text-xs font-bold text-pine/50">Raw passwords are never shown in audit history.</p>
        </div>
        {credentialAuditLogs.length ? (
          <div className="space-y-3">
            {credentialAuditLogs.map(({ log, messages }) => (
              <div key={log._id} className="rounded-2xl border border-pine/10 bg-butter px-4 py-3">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <p className="font-black text-pine">{formatDateTime(log.created_at)}</p>
                  <p className="text-xs font-bold text-pine/50">Updated by {log.actor_email || 'system'}</p>
                </div>
                <ul className="mt-2 space-y-1">
                  {messages.map((message) => (
                    <li key={message} className="text-sm font-bold text-pine/75">{message}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-pine/10 bg-butter px-4 py-4 text-sm font-bold text-pine/55">
            No admin email or password update history found for this company.
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  helper,
  dark = false,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  helper: string;
  dark?: boolean;
}) {
  return (
    <div className={`rounded-3xl p-5 shadow-sm ${dark ? 'bg-pine text-butter' : 'border-2 border-pine/10 bg-butter-light text-pine'}`}>
      <div className="flex items-center gap-2">
        {icon}
        <p className={`text-xs font-black uppercase tracking-wider ${dark ? 'text-butter/60' : 'text-pine/50'}`}>{label}</p>
      </div>
      <p className="mt-3 text-3xl font-black">{value}</p>
      <p className={`mt-1 text-sm font-bold ${dark ? 'text-butter/70' : 'text-pine/60'}`}>{helper}</p>
    </div>
  );
}

function DetailSection({ title, items }: { title: string; items: Array<[string, any]> }) {
  return (
    <section className="rounded-3xl border-2 border-pine/10 bg-butter-light p-5 md:p-6">
      <h2 className="text-xl font-black text-pine mb-4">{title}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        {items.map(([label, value]) => (
          <InfoTile key={label} label={label} value={formatValue(value)} />
        ))}
      </div>
    </section>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-butter border border-pine/10 px-4 py-3">
      <p className="text-xs font-black uppercase tracking-wider text-pine/45">{label}</p>
      <p className="mt-1 break-words font-bold text-pine">{value}</p>
    </div>
  );
}

function formatDateTime(value?: string) {
  return value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '-';
}

function formatValue(value?: string | number | null) {
  if (value === undefined || value === null || value === '') return '-';
  return String(value);
}

function formatCurrency(value?: string | number | null) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

function getCredentialChangeMessages(log: ApiAuditLog) {
  const metadata = log.metadata || {};
  const credentialChanges = metadata.admin_credential_changes || {};
  const messages: string[] = [];

  Object.entries(credentialChanges).forEach(([field, change]: [string, any]) => {
    if (field === 'admin_password') {
      messages.push('Login password changed');
      return;
    }

    const label = field
      .replace('admin_', 'Admin ')
      .replace('tenant_login_url', 'Tenant software URL')
      .replace(/_/g, ' ');
    messages.push(`${label} changed from ${formatValue(change?.from)} to ${formatValue(change?.to)}`);
  });

  if (!messages.length && metadata.admin_password) {
    messages.push('Login password changed');
  }
  if (!messages.length && metadata.admin_email) {
    messages.push(`Admin login email updated to ${metadata.admin_email}`);
  }

  return messages;
}

/** Database-per-tenant setup status, retry, and first-admin invite link. */
function SetupAccessPanel({ company, onChanged }: { company: any; onChanged: () => void }) {
  const id = company.tenant_id || company._id;
  const [status, setStatus] = useState<any | null>(company.registry || null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [retryUri, setRetryUri] = useState('');
  const [retryAws, setRetryAws] = useState({ aws_region: '', aws_access_key_id: '', aws_secret_access_key: '' });
  const needsSetup = company.status === 'provisioning' || company.status === 'failed';
  const inviteAccepted = Boolean(status?.initialAdmin?.acceptedAt);

  useEffect(() => {
    if (!needsSetup) return;
    superAdminApi.provisioningStatus(id).then(setStatus).catch(() => undefined);
  }, [id, needsSetup]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErrorMsg('');
    setMessage('');
    try {
      await fn();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Request failed');
      if (err?.tenant) setStatus(err.tenant);
    } finally {
      setBusy(false);
    }
  };

  const retry = () =>
    run(async () => {
      const payload: Record<string, string> = {};
      if (retryUri.trim()) payload.database_uri = retryUri.trim();
      Object.entries(retryAws).forEach(([k, v]) => {
        if (v.trim()) payload[k] = v.trim();
      });
      const data = await superAdminApi.retryProvisioning(id, payload);
      setRetryUri('');
      setRetryAws({ aws_region: '', aws_access_key_id: '', aws_secret_access_key: '' });
      if (data?.invite_url) setInviteUrl(data.invite_url);
      setMessage('Setup completed. Company is active.');
      onChanged();
    });

  const [storage, setStorage] = useState({
    s3_bucket: '',
    aws_region: '',
    aws_access_key_id: '',
    aws_secret_access_key: '',
    copy_existing: true,
  });
  const [showStorage, setShowStorage] = useState(false);
  const changeStorage = () =>
    run(async () => {
      const payload: Record<string, any> = { copy_existing: storage.copy_existing };
      (['s3_bucket', 'aws_region', 'aws_access_key_id', 'aws_secret_access_key'] as const).forEach((k) => {
        if (storage[k].trim()) payload[k] = storage[k].trim();
      });
      const data = await superAdminApi.changeStorage(id, payload);
      setStorage({ s3_bucket: '', aws_region: '', aws_access_key_id: '', aws_secret_access_key: '', copy_existing: true });
      setShowStorage(false);
      setMessage(
        `Storage switched to ${data?.s3Bucket} (${data?.awsRegion})${data?.ownAwsAccount ? ' — company AWS account' : ''}. ${data?.copiedObjects ?? 0} existing file(s) copied.`,
      );
      onChanged();
    });

  const newInvite = () =>
    run(async () => {
      const data = await superAdminApi.reissueAdminInvite(id);
      setInviteUrl(data?.invite_url || '');
      setMessage('New one-time link created. Purana link ab kaam nahi karega.');
    });

  return (
    <div className="rounded-[2rem] border-2 border-pine/10 bg-butter-light p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-black text-pine">Setup &amp; Access</h2>
        <span className="text-xs font-bold text-pine/55">
          {company.isolation_mode === 'legacy_shared' ? 'Legacy shared database' : 'Dedicated database + private bucket'}
          {company.tenant_slug ? ` · slug: ${company.tenant_slug}` : ''}
        </span>
      </div>
      {company.unreachable && (
        <p className="rounded-xl border-2 border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
          Company database abhi reachable nahi hai. Atlas cluster / credentials check karo.
        </p>
      )}
      {needsSetup && <ProvisioningSteps steps={status?.provisioning?.steps} />}
      {needsSetup && (
        <div className="space-y-3">
          <input
            type="password"
            autoComplete="off"
            value={retryUri}
            onChange={(e) => setRetryUri(e.target.value)}
            placeholder="Corrected MongoDB URI (optional — leave empty to retry with stored credentials)"
            className="w-full bg-butter border-2 border-pine/20 rounded-xl py-3 px-4 text-pine font-medium outline-none focus:border-pine"
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input value={retryAws.aws_region} onChange={(e) => setRetryAws({ ...retryAws, aws_region: e.target.value })} placeholder="AWS region (optional)" className="w-full bg-butter border-2 border-pine/20 rounded-xl py-3 px-4 text-pine font-medium outline-none focus:border-pine" />
            <input value={retryAws.aws_access_key_id} onChange={(e) => setRetryAws({ ...retryAws, aws_access_key_id: e.target.value })} autoComplete="off" placeholder="AWS Access Key ID (optional)" className="w-full bg-butter border-2 border-pine/20 rounded-xl py-3 px-4 text-pine font-medium outline-none focus:border-pine" />
            <input type="password" value={retryAws.aws_secret_access_key} onChange={(e) => setRetryAws({ ...retryAws, aws_secret_access_key: e.target.value })} autoComplete="off" placeholder="AWS Secret Access Key (optional)" className="w-full bg-butter border-2 border-pine/20 rounded-xl py-3 px-4 text-pine font-medium outline-none focus:border-pine" />
          </div>
          <button onClick={retry} disabled={busy} className="px-4 py-2 bg-pine text-butter font-bold rounded-xl disabled:opacity-60">
            {busy ? 'Working…' : 'Retry setup'}
          </button>
        </div>
      )}
      {company.status === 'active' && company.isolation_mode !== 'legacy_shared' && !inviteAccepted && (
        <button onClick={newInvite} disabled={busy} className="px-4 py-2 border-2 border-pine/20 text-pine font-bold rounded-xl hover:bg-pine/5 disabled:opacity-60">
          {busy ? 'Working…' : 'New admin invite link'}
        </button>
      )}
      {inviteUrl && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-pine/60 mb-1">One-time password setup link (shown once)</p>
          <code className="block break-all rounded-xl border-2 border-pine/15 bg-butter px-4 py-3 text-sm text-pine">{inviteUrl}</code>
        </div>
      )}
      {company.status === 'active' && company.isolation_mode !== 'legacy_shared' && (
        <div className="rounded-xl border-2 border-pine/10 bg-butter p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-pine">
              File storage: <span className="font-mono">{company.registry?.s3Bucket || '-'}</span>
              {company.registry?.awsRegion ? ` (${company.registry.awsRegion})` : ''}
              {company.registry?.hasOwnAwsCredentials ? ' · company AWS account' : ' · platform AWS account'}
            </p>
            <button type="button" onClick={() => setShowStorage((v) => !v)} className="text-sm font-bold underline text-pine">
              {showStorage ? 'Cancel' : 'Change storage'}
            </button>
          </div>
          {showStorage && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {([
                  ['s3_bucket', 'New bucket name (e.g. innoventure-data)', 'text'],
                  ['aws_region', 'Bucket region (e.g. us-east-1)', 'text'],
                  ['aws_access_key_id', 'Company AWS Access Key ID', 'text'],
                  ['aws_secret_access_key', 'Company AWS Secret Access Key', 'password'],
                ] as const).map(([key, placeholder, type]) => (
                  <input
                    key={key}
                    type={type}
                    autoComplete="off"
                    value={storage[key]}
                    onChange={(e) => setStorage({ ...storage, [key]: e.target.value })}
                    placeholder={placeholder}
                    className="w-full bg-butter-light border-2 border-pine/20 rounded-xl py-3 px-4 text-pine font-medium outline-none focus:border-pine"
                  />
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm font-bold text-pine">
                <input
                  type="checkbox"
                  checked={storage.copy_existing}
                  onChange={(e) => setStorage({ ...storage, copy_existing: e.target.checked })}
                />
                Purani files nayi bucket me copy karo (purani bucket se kuch delete nahi hoga)
              </label>
              <button onClick={changeStorage} disabled={busy || !storage.s3_bucket.trim()} className="px-4 py-2 bg-pine text-butter font-bold rounded-xl disabled:opacity-60">
                {busy ? 'Checking bucket & copying…' : 'Switch storage'}
              </button>
            </div>
          )}
        </div>
      )}
      {message && <p className="text-sm font-bold text-green-700">{message}</p>}
      {errorMsg && <p className="text-sm font-bold text-red-700 break-words">{errorMsg}</p>}
    </div>
  );
}
