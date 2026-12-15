import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Eye, EyeOff, RotateCcw } from 'lucide-react';
import type { ApiFeature, ApiPlan } from '../types';
import { superAdminApi } from '../services/superAdminApi';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ProvisioningSteps } from '../components/ProvisioningSteps';
import { cn } from '../utils';

const CORE_FEATURE_KEY = 'case_management';
const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/;

const toDateInputValue = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const addMonths = (date: Date, months: number) => {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
};
const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');

const emptyForm = {
  name: '',
  display_name: '',
  description: '',
  tenant_slug: '',
  admin_name: '',
  admin_email: '',
  admin_personal_email: '',
  admin_mobile: '',
  plan: 'starter',
  subscription_start_date: toDateInputValue(new Date()),
  subscription_end_date: toDateInputValue(addMonths(new Date(), 1)),
  features: ['hrms', 'case_management'],
  database_mode: 'uri' as 'uri' | 'ref',
  database_uri: '',
  database_secret_ref: '',
  database_name: '',
  s3_bucket: '',
  s3_create_bucket: true,
  aws_region: 'ap-south-1',
  aws_access_key_id: '',
  aws_secret_access_key: '',
};

type CreateResult = {
  companyId: string;
  companyName: string;
  loginUrl: string;
  inviteUrl: string | null;
  adminEmail: string;
};

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-wider text-pine/60 mb-1.5">{label}</p>
      <div className="flex items-stretch gap-2">
        <code className="flex-1 break-all rounded-xl border-2 border-pine/15 bg-butter px-4 py-3 text-sm text-pine">{value}</code>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              /* clipboard blocked */
            }
          }}
          className="shrink-0 rounded-xl border-2 border-pine/20 px-3 text-pine hover:bg-pine/5"
          aria-label={`Copy ${label}`}
        >
          {copied ? <Check size={18} /> : <Copy size={18} />}
        </button>
      </div>
    </div>
  );
}

export function CompanyCreateView({ onBack }: { onBack: () => void }) {
  const [plans, setPlans] = useState<ApiPlan[]>([]);
  const [features, setFeatures] = useState<ApiFeature[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [slugTouched, setSlugTouched] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showUri, setShowUri] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [result, setResult] = useState<CreateResult | null>(null);
  const [failedTenant, setFailedTenant] = useState<any | null>(null);
  const [retryUri, setRetryUri] = useState('');
  const [retryAws, setRetryAws] = useState({ aws_region: '', aws_access_key_id: '', aws_secret_access_key: '' });

  useEffect(() => {
    const loadSetupData = async () => {
      try {
        const [planList, featureList] = await Promise.all([
          superAdminApi.plans(),
          superAdminApi.features(),
        ]);
        setPlans(planList || []);
        setFeatures(featureList || []);
      } catch (err: any) {
        setError(err?.message || 'Unable to load setup data.');
      }
    };
    loadSetupData();
  }, []);

  const updateField = (field: string, value: any) => {
    setForm((current) => {
      const next = { ...current, [field]: value };
      // Suggest a login slug from the company name until the user edits it.
      if (field === 'name' && !slugTouched) next.tenant_slug = slugify(String(value));
      return next;
    });
    setFormErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const updateMobile = (value: string) => {
    updateField('admin_mobile', value.replace(/\D/g, '').slice(0, 10));
  };

  const isCoreFeature = (feature: ApiFeature) =>
    feature.key === CORE_FEATURE_KEY || feature.name?.toLowerCase().includes('case management');

  const getFieldError = (field: string) => formErrors[field];

  const requiredLabel = (label: string) => (
    <>
      {label} <span className="text-red-600">*</span>
    </>
  );

  const validateForm = () => {
    const errors: Record<string, string> = {};
    const requiredFields: [string, string][] = [
      ['name', 'Company Name is required.'],
      ['tenant_slug', 'Login URL slug is required.'],
      ['admin_name', 'Admin Name is required.'],
      ['admin_email', 'User Login / Email Address is required.'],
      ['admin_mobile', 'Mobile Number is required.'],
      ['subscription_start_date', 'Subscription Start Date is required.'],
      ['subscription_end_date', 'Subscription End Date is required.'],
    ];
    requiredFields.forEach(([field, message]) => {
      if (!String((form as any)[field] || '').trim()) errors[field] = message;
    });

    if (form.tenant_slug && !SLUG_PATTERN.test(form.tenant_slug)) {
      errors.tenant_slug = '3-63 characters: lowercase letters, digits and hyphens (not at the ends).';
    }
    if (form.database_mode === 'uri') {
      if (!/^mongodb(\+srv)?:\/\/\S+$/i.test(form.database_uri.trim())) {
        errors.database_uri = 'Paste the dedicated MongoDB URI (mongodb+srv://...).';
      }
    } else if (!/^(aws-sm:|env:)\S+$/.test(form.database_secret_ref.trim())) {
      errors.database_secret_ref = 'Use aws-sm:<secret-id> (or env:NAME in non-production).';
    }
    if (form.database_name && !/^[A-Za-z0-9_-]{1,63}$/.test(form.database_name)) {
      errors.database_name = 'Letters, digits, _ and - only.';
    }
    if (form.s3_bucket && !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(form.s3_bucket)) {
      errors.s3_bucket = 'Lowercase letters, digits and hyphens (3-63).';
    }
    if (form.aws_region && !/^[a-z]{2}(-gov)?-[a-z]+-[0-9]$/.test(form.aws_region.trim())) {
      errors.aws_region = 'Example: ap-south-1';
    }
    if (Boolean(form.aws_access_key_id.trim()) !== Boolean(form.aws_secret_access_key.trim())) {
      errors.aws_secret_access_key = 'Access Key ID aur Secret Access Key dono do (ya dono khaali chhodo).';
    }
    if (form.admin_mobile && !/^\d{10}$/.test(form.admin_mobile)) {
      errors.admin_mobile = 'Mobile Number must be exactly 10 digits.';
    }
    if (form.admin_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.admin_email)) {
      errors.admin_email = 'Please enter a valid User Login / Email Address.';
    }
    if (form.admin_personal_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.admin_personal_email)) {
      errors.admin_personal_email = 'Please enter a valid Personal Email.';
    }
    if (!form.features.length) {
      errors.features = 'Please select at least one feature.';
    } else if (!form.features.includes(CORE_FEATURE_KEY)) {
      errors.features = 'Case Management is mandatory and cannot be removed.';
    }
    if (form.subscription_start_date && form.subscription_end_date) {
      const start = new Date(form.subscription_start_date);
      const end = new Date(form.subscription_end_date);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        errors.subscription_end_date = 'Please enter a valid subscription date range.';
      } else if (end <= start) {
        errors.subscription_end_date = 'Subscription End Date must be after Start Date.';
      }
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const toggleFeature = (featureKey: string) => {
    if (featureKey === CORE_FEATURE_KEY) {
      setFormErrors((current) => ({ ...current, features: 'Case Management is mandatory and cannot be removed.' }));
      return;
    }
    setForm((current) => ({
      ...current,
      features: current.features.includes(featureKey)
        ? current.features.filter((feature) => feature !== featureKey)
        : [...current.features, featureKey],
    }));
    setFormErrors((current) => {
      const next = { ...current };
      delete next.features;
      return next;
    });
  };

  /** Apply the chosen package dates once the company is active. */
  const applySubscription = async (companyId: string) => {
    try {
      await superAdminApi.updateSubscription(companyId, {
        plan_key: form.plan,
        status: 'active',
        start_date: form.subscription_start_date,
        renewal_date: form.subscription_end_date,
        apply_plan_features: false,
      });
    } catch {
      /* company is created; dates can be edited later from the Edit screen */
    }
  };

  const toResult = (data: any): CreateResult => ({
    companyId: data?.company?._id || data?.company?.tenant_id,
    companyName: data?.company?.display_name || data?.company?.name || form.name,
    loginUrl: data?.default_admin?.login_url || data?.company?.login_url || '',
    inviteUrl: data?.default_admin?.invite_url || null,
    adminEmail: data?.default_admin?.email || form.admin_email,
  });

  const saveCompany = async () => {
    try {
      setSaving(true);
      setError('');
      setFailedTenant(null);
      const { database_mode, database_uri, database_secret_ref, ...rest } = form;
      const payload: Record<string, any> = {
        ...rest,
        ...(database_mode === 'uri'
          ? { database_uri: database_uri.trim() }
          : { database_secret_ref: database_secret_ref.trim() }),
      };
      Object.keys(payload).forEach((key) => {
        if (payload[key] === '') delete payload[key];
      });
      const data = await superAdminApi.createCompany(payload);
      const created = toResult(data);
      if (created.companyId) await applySubscription(created.companyId);
      // Secrets are not kept in the browser after submit.
      setForm((current) => ({ ...current, database_uri: '', aws_secret_access_key: '' }));
      setResult(created);
    } catch (err: any) {
      setError(err?.message || 'Unable to create company.');
      if (err?.tenant) setFailedTenant(err.tenant);
      setForm((current) => ({ ...current, database_uri: '', aws_secret_access_key: '' }));
    } finally {
      setSaving(false);
      setIsConfirmOpen(false);
    }
  };

  const retry = async () => {
    if (!failedTenant?.tenantId) return;
    try {
      setSaving(true);
      setError('');
      const retryPayload: Record<string, string> = {};
      if (retryUri.trim()) retryPayload.database_uri = retryUri.trim();
      Object.entries(retryAws).forEach(([k, v]) => {
        if (v.trim()) retryPayload[k] = v.trim();
      });
      const data = await superAdminApi.retryProvisioning(failedTenant.tenantId, retryPayload);
      setRetryUri('');
      setRetryAws({ aws_region: '', aws_access_key_id: '', aws_secret_access_key: '' });
      const companyId = data?.tenant?.companyRef || data?.tenant?.tenantId;
      if (companyId) await applySubscription(companyId);
      setFailedTenant(null);
      setResult({
        companyId,
        companyName: data?.tenant?.companyName || form.name,
        loginUrl: data?.login_url || '',
        inviteUrl: data?.invite_url || null,
        adminEmail: data?.tenant?.initialAdmin?.email || form.admin_email,
      });
    } catch (err: any) {
      setError(err?.message || 'Retry failed.');
      if (err?.tenant) setFailedTenant(err.tenant);
      else {
        try {
          setFailedTenant(await superAdminApi.provisioningStatus(failedTenant.tenantId));
        } catch {
          /* keep previous status */
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!validateForm()) return;
    setIsConfirmOpen(true);
  };

  if (result) {
    return (
      <div className="w-full max-w-3xl space-y-6">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.22em] text-pine/45">Tenant Setup</p>
          <h1 className="mt-1 text-3xl md:text-4xl font-black tracking-tight text-pine">{result.companyName} is live</h1>
          <p className="mt-2 text-pine/70 font-medium">
            Dedicated database, private S3 bucket and first admin are ready.
          </p>
        </div>
        <div className="rounded-[2rem] border-2 border-pine/10 bg-butter-light p-6 md:p-8 shadow-sm space-y-5">
          {result.loginUrl && <CopyField label="Company login URL" value={result.loginUrl} />}
          {result.inviteUrl ? (
            <>
              <CopyField label={`One-time password setup link for ${result.adminEmail}`} value={result.inviteUrl} />
              <p className="rounded-xl border-2 border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">
                Ye link sirf abhi dikh raha hai. Admin ko securely bhejo — wo isse apna password set karega, phir login URL se login karega.
                Link kho jaye to company detail se "New invite" bana sakte ho.
              </p>
            </>
          ) : null}
        </div>
        <button onClick={onBack} className="px-5 py-3 bg-pine text-butter font-bold rounded-xl hover:bg-pine-light shadow-md">
          Back to tenants
        </button>
      </div>
    );
  }

  const inputCls = (field: string) =>
    cn(
      'w-full bg-butter border-2 rounded-xl py-3 px-4 text-pine font-medium outline-none focus:border-pine transition-colors shadow-sm',
      getFieldError(field) ? 'border-red-400' : 'border-pine/20',
    );
  const errorText = (field: string) =>
    getFieldError(field) ? <p className="mt-1 text-xs font-bold text-red-600">{getFieldError(field)}</p> : null;
  const labelCls = 'block text-xs font-bold text-pine/60 tracking-wider mb-1.5 uppercase';

  return (
    <div className="w-full max-w-5xl space-y-6">
      <div>
        <button onClick={onBack} className="mb-4 inline-flex items-center gap-2 rounded-full border-2 border-pine/10 px-4 py-2 text-sm font-black text-pine hover:bg-pine/5">
          <ArrowLeft size={18} /> Back to tenants
        </button>
        <p className="text-xs font-black uppercase tracking-[0.22em] text-pine/45">Tenant Setup</p>
        <h1 className="mt-1 text-3xl md:text-4xl font-black tracking-tight text-pine">Create Company</h1>
        <p className="mt-2 max-w-2xl text-pine/70 font-medium">
          Har company ka apna alag MongoDB database aur apna private S3 bucket hota hai. Create karte hi
          database credentials encrypt hokar save honge, database aur bucket validate honge, default roles bannege
          aur first admin ke liye one-time invite link milega.
        </p>
      </div>

      {error && <div className="rounded-2xl border-2 border-red-200 bg-red-50 px-5 py-4 text-red-700 font-bold break-words">{error}</div>}

      {failedTenant && (
        <div className="rounded-[2rem] border-2 border-red-200 bg-butter-light p-6 space-y-4">
          <h2 className="text-lg font-black text-pine">Setup stopped — fix and retry</h2>
          <ProvisioningSteps steps={failedTenant?.provisioning?.steps} />
          <div>
            <label className={labelCls}>Corrected MongoDB URI (optional)</label>
            <input
              type="password"
              autoComplete="off"
              value={retryUri}
              onChange={(event) => setRetryUri(event.target.value)}
              placeholder="Leave empty to retry with the stored credentials"
              className={inputCls('retry_uri')}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input value={retryAws.aws_region} onChange={(e) => setRetryAws({ ...retryAws, aws_region: e.target.value })} placeholder="AWS region (optional)" className={inputCls('r_region')} />
            <input value={retryAws.aws_access_key_id} onChange={(e) => setRetryAws({ ...retryAws, aws_access_key_id: e.target.value })} placeholder="AWS Access Key ID (optional)" autoComplete="off" className={inputCls('r_key')} />
            <input type="password" value={retryAws.aws_secret_access_key} onChange={(e) => setRetryAws({ ...retryAws, aws_secret_access_key: e.target.value })} placeholder="AWS Secret Access Key (optional)" autoComplete="off" className={inputCls('r_secret')} />
          </div>
          <button
            type="button"
            onClick={retry}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-3 bg-pine text-butter font-bold rounded-xl hover:bg-pine-light disabled:opacity-60"
          >
            <RotateCcw size={18} /> {saving ? 'Retrying...' : 'Retry setup'}
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="rounded-[2rem] border-2 border-pine/10 bg-butter-light p-6 md:p-8 shadow-sm space-y-6">
        <section>
          <h2 className="text-xl font-black text-pine mb-4">Company Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{requiredLabel('Company Name')}</label>
              <input value={form.name} onChange={(e) => updateField('name', e.target.value)} className={inputCls('name')} />
              {errorText('name')}
            </div>
            <div>
              <label className={labelCls}>Display Name</label>
              <input value={form.display_name} onChange={(e) => updateField('display_name', e.target.value)} className={inputCls('display_name')} />
            </div>
            <div>
              <label className={labelCls}>{requiredLabel('Login URL slug')}</label>
              <input
                value={form.tenant_slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  updateField('tenant_slug', e.target.value.toLowerCase());
                }}
                placeholder="acme-valuers"
                className={inputCls('tenant_slug')}
              />
              {errorText('tenant_slug') || (
                <p className="mt-1 text-xs font-bold text-pine/50">Users login at: …/#/t/{form.tenant_slug || 'slug'}</p>
              )}
            </div>
            <div>
              <label className={labelCls}>Plan</label>
              <select value={form.plan} onChange={(e) => updateField('plan', e.target.value)} className="w-full bg-butter border-2 border-pine/20 rounded-xl py-3 px-4 text-pine font-bold outline-none focus:border-pine transition-colors shadow-sm">
                {plans.map((plan) => <option key={plan.key} value={plan.key}>{plan.name}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Description</label>
              <textarea value={form.description} onChange={(e) => updateField('description', e.target.value)} rows={3} className={inputCls('description')} />
            </div>
          </div>
        </section>

        <section className="border-t border-pine/10 pt-6">
          <h2 className="text-xl font-black text-pine mb-2">Dedicated Database &amp; Storage</h2>
          <p className="text-sm font-bold text-pine/60 mb-4">
            Atlas me is company ke liye alag cluster/database aur DB user pehle bana lo. URI encrypt hokar save hota hai —
            plain text me kahin store ya dobara show nahi hota. Madhukar ka database yahan kabhi mat dena.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Database credentials</label>
              <select value={form.database_mode} onChange={(e) => updateField('database_mode', e.target.value)} className="w-full bg-butter border-2 border-pine/20 rounded-xl py-3 px-4 text-pine font-bold outline-none focus:border-pine shadow-sm">
                <option value="uri">Paste MongoDB URI</option>
                <option value="ref">Existing secret reference</option>
              </select>
            </div>
            {form.database_mode === 'uri' ? (
              <div>
                <label className={labelCls}>{requiredLabel('MongoDB URI')}</label>
                <div className="relative">
                  <input
                    type={showUri ? 'text' : 'password'}
                    autoComplete="off"
                    value={form.database_uri}
                    onChange={(e) => updateField('database_uri', e.target.value)}
                    placeholder="mongodb+srv://user:pass@cluster.mongodb.net/"
                    className={cn(inputCls('database_uri'), 'pr-12')}
                  />
                  <button type="button" onClick={() => setShowUri((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-pine/55 hover:bg-pine/10" aria-label={showUri ? 'Hide URI' : 'Show URI'}>
                    {showUri ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {errorText('database_uri')}
              </div>
            ) : (
              <div>
                <label className={labelCls}>{requiredLabel('Secret reference')}</label>
                <input value={form.database_secret_ref} onChange={(e) => updateField('database_secret_ref', e.target.value)} placeholder="aws-sm:valuxpert/tenants/<id>/mongodb" className={inputCls('database_secret_ref')} />
                {errorText('database_secret_ref')}
              </div>
            )}
            <div>
              <label className={labelCls}>Database name</label>
              <input value={form.database_name} onChange={(e) => updateField('database_name', e.target.value)} placeholder={`valuxpert_${(form.tenant_slug || 'slug').replace(/-/g, '_')}`} className={inputCls('database_name')} />
              {errorText('database_name')}
            </div>
            <div>
              <label className={labelCls}>S3 bucket</label>
              <input value={form.s3_bucket} onChange={(e) => updateField('s3_bucket', e.target.value.toLowerCase())} placeholder={`valuxpert-${form.tenant_slug || 'slug'}`} className={inputCls('s3_bucket')} />
              {errorText('s3_bucket')}
            </div>
            <div className="md:col-span-2 rounded-xl border-2 border-pine/10 bg-butter p-4 space-y-3">
              <p className="text-sm font-bold text-pine">
                AWS account (optional) — bucket agar company ke apne AWS account me hai to uski keys do.
                Khaali chhodoge to platform ka AWS account (backend .env wali key) use hoga. Keys encrypt hokar save hoti hain.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>AWS Region</label>
                  <input value={form.aws_region} onChange={(e) => updateField('aws_region', e.target.value.trim())} placeholder="ap-south-1" className={inputCls('aws_region')} />
                  {errorText('aws_region')}
                </div>
                <div>
                  <label className={labelCls}>Access Key ID</label>
                  <input value={form.aws_access_key_id} onChange={(e) => updateField('aws_access_key_id', e.target.value.trim())} autoComplete="off" placeholder="AKIA..." className={inputCls('aws_access_key_id')} />
                </div>
                <div>
                  <label className={labelCls}>Secret Access Key</label>
                  <input type="password" value={form.aws_secret_access_key} onChange={(e) => updateField('aws_secret_access_key', e.target.value.trim())} autoComplete="off" className={inputCls('aws_secret_access_key')} />
                  {errorText('aws_secret_access_key')}
                </div>
              </div>
            </div>
            <label className="md:col-span-2 flex items-center gap-3 text-sm font-bold text-pine">
              <input type="checkbox" checked={form.s3_create_bucket} onChange={(e) => updateField('s3_create_bucket', e.target.checked)} />
              Bucket na ho to private bucket automatically create karo
            </label>
          </div>
        </section>

        <section className="border-t border-pine/10 pt-6">
          <h2 className="text-xl font-black text-pine mb-2">Package Date Range</h2>
          <p className="text-sm font-bold text-pine/60 mb-4">Tenant panel will be blocked automatically after subscription end date.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              ['subscription_start_date', 'Subscription Start Date'],
              ['subscription_end_date', 'Subscription End Date'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className={labelCls}>{requiredLabel(label)}</label>
                <input type="date" value={(form as any)[key]} onChange={(e) => updateField(key, e.target.value)} className={inputCls(key)} />
                {errorText(key)}
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-pine/10 pt-6">
          <h2 className="text-xl font-black text-pine mb-2">First Company Admin</h2>
          <p className="text-sm font-bold text-pine/60 mb-4">
            Password yahan set nahi hota. Admin ko one-time link milega jisse wo khud password set karega.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{requiredLabel('Admin Name')}</label>
              <input value={form.admin_name} onChange={(e) => updateField('admin_name', e.target.value)} className={inputCls('admin_name')} />
              {errorText('admin_name')}
            </div>
            <div>
              <label className={labelCls}>{requiredLabel('User Login / Email Address')}</label>
              <input type="email" value={form.admin_email} onChange={(e) => updateField('admin_email', e.target.value)} className={inputCls('admin_email')} />
              {errorText('admin_email')}
            </div>
            <div>
              <label className={labelCls}>Personal Email</label>
              <input type="email" value={form.admin_personal_email} onChange={(e) => updateField('admin_personal_email', e.target.value)} className={inputCls('admin_personal_email')} />
              {errorText('admin_personal_email')}
            </div>
            <div>
              <label className={labelCls}>{requiredLabel('Mobile Number')}</label>
              <input type="tel" inputMode="numeric" maxLength={10} value={form.admin_mobile} onChange={(e) => updateMobile(e.target.value)} className={inputCls('admin_mobile')} />
              {errorText('admin_mobile')}
            </div>
          </div>
        </section>

        <section className="border-t border-pine/10 pt-6">
          <h2 className="text-xl font-black text-pine mb-4">Feature Flags</h2>
          {getFieldError('features') && (
            <div className="mb-3 rounded-xl border-2 border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{getFieldError('features')}</div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {features.map((feature) => (
              <label key={feature.key} className={cn('flex items-start gap-3 rounded-2xl bg-butter border border-pine/10 p-4 hover:border-pine/30', isCoreFeature(feature) ? 'cursor-not-allowed opacity-90' : 'cursor-pointer')}>
                <input type="checkbox" checked={form.features.includes(feature.key)} disabled={isCoreFeature(feature)} onChange={() => toggleFeature(feature.key)} className="mt-1" />
                <span>
                  <strong className="block text-pine">{feature.name}</strong>
                  <small className="text-pine/55 font-bold">
                    {feature.description}
                    {isCoreFeature(feature) ? ' Mandatory core feature' : ''}
                  </small>
                </span>
              </label>
            ))}
          </div>
        </section>

        <div className="pt-2 flex flex-col sm:flex-row gap-3">
          <button type="button" onClick={onBack} className="flex-1 px-4 py-3 border-2 border-pine/20 text-pine font-bold rounded-xl hover:bg-pine/5 transition-colors cursor-pointer">Cancel</button>
          <button type="submit" disabled={saving} className="flex-1 px-4 py-3 bg-pine text-butter font-bold rounded-xl hover:bg-pine-light transition-colors shadow-md cursor-pointer disabled:opacity-60">
            {saving ? 'Setting up company… (can take up to a minute)' : 'Create & Setup'}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={isConfirmOpen}
        title="Create company?"
        message={`${form.name || 'This company'} ke liye dedicated database aur S3 bucket validate/create hoga. Continue?`}
        confirmLabel="Create"
        loading={saving}
        onCancel={() => setIsConfirmOpen(false)}
        onConfirm={saveCompany}
      />
    </div>
  );
}
