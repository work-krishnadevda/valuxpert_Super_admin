import { clearCredentialKey, containsPassword, sealBody } from './credentialEnvelope';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'https://karmyug-apple-backend.onrender.com/api';
const TOKEN_KEY = 'valuxpert_superadmin_token';

type RequestOptions = RequestInit & {
  skipAuth?: boolean;
};

async function request<T>(path: string, options: RequestOptions = {}, retried = false): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY);

  // Passwords are never sent in clear: seal them into the encrypted envelope.
  let body = options.body;
  if (typeof body === 'string') {
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(body);
    } catch {
      parsed = null; // not JSON → sent as-is
    }
    if (containsPassword(parsed)) {
      body = JSON.stringify(await sealBody(parsed as Record<string, any>, API_BASE_URL));
    }
  }
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (!options.skipAuth && token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    body,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    // Backend rotated its credential key → refetch once and retry.
    if (!retried && typeof payload === 'object' && payload?.code === 'CREDENTIAL_KEY_STALE') {
      clearCredentialKey();
      return request<T>(path, options, true);
    }
    const raw =
      typeof payload === 'object'
        ? payload?.message || payload?.data || payload?.error
        : payload;
    const message = Array.isArray(raw) ? raw.join(', ') : typeof raw === 'object' && raw ? raw.message || JSON.stringify(raw) : raw;
    const error: any = new Error(message || `Request failed with status ${response.status}`);
    error.status = response.status;
    // Provisioning failures include the tenant's step-by-step status.
    if (typeof payload === 'object' && payload?.tenant) error.tenant = payload.tenant;
    throw error;
  }

  return payload?.data ?? payload;
}

export const authStore = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  setToken: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const superAdminApi = {
  async login(credentials: { email: string; password: string }) {
    const data = await request<{ access_token: string; data: any }>('/super-admin/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
      skipAuth: true,
    });
    authStore.setToken(data.access_token);
    return data;
  },

  dashboard: () => request<any>('/super-admin/dashboard'),
  companies: () => request<any[]>('/super-admin/companies'),
  suspendedCompanies: () => request<any[]>('/super-admin/companies/suspended'),
  trashedCompanies: () => request<any[]>('/super-admin/companies/trash'),
  company: (id: string) => request<any>(`/super-admin/companies/${id}`),
  companyUsage: (id: string) => request<any>(`/super-admin/companies/${id}/usage`),
  companyBilling: (id: string) => request<any>(`/super-admin/companies/${id}/billing`),
  companyPayments: (id: string) => request<any[]>(`/super-admin/companies/${id}/payments`),
  companyUsers: (id: string, params: Record<string, string | number | undefined> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') query.set(key, String(value));
    });
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return request<any>(`/super-admin/companies/${id}/users${suffix}`);
  },
  tenantUsers: (params: Record<string, string | number | undefined> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') query.set(key, String(value));
    });
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return request<any>(`/super-admin/users${suffix}`);
  },
  companyAuditLogs: (id: string) => request<any[]>(`/super-admin/companies/${id}/audit-logs`),
  companySettings: (id: string) => request<any>(`/super-admin/companies/${id}/settings`),
  auditLogs: () => request<any[]>('/super-admin/audit-logs'),
  billing: () => request<any>('/super-admin/billing'),
  plans: () => request<any[]>('/super-admin/plans'),
  features: () => request<any[]>('/super-admin/features'),

  createCompany: (payload: any) =>
    request<any>('/super-admin/companies', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCompany: (id: string, payload: any) =>
    request<any>(`/super-admin/companies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  suspendCompany: (id: string) =>
    request<any>(`/super-admin/companies/${id}/suspend`, { method: 'PATCH' }),

  activateCompany: (id: string) =>
    request<any>(`/super-admin/companies/${id}/activate`, { method: 'PATCH' }),

  deleteCompany: (id: string, reason: string) =>
    request<any>(`/super-admin/companies/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }),

  restoreCompany: (id: string) =>
    request<any>(`/super-admin/companies/${id}/restore`, { method: 'PATCH' }),

  permanentlyDeleteCompany: (id: string) =>
    request<any>(`/super-admin/companies/${id}/permanent`, { method: 'DELETE' }),

  updateFeatures: (id: string, features: string[]) =>
    request<any>(`/super-admin/companies/${id}/features`, {
      method: 'PATCH',
      body: JSON.stringify({ features }),
    }),

  updateSubscription: (id: string, payload: any) =>
    request<any>(`/super-admin/companies/${id}/subscription`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateCompanyBilling: (id: string, payload: any) =>
    request<any>(`/super-admin/companies/${id}/billing`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  addCompanyPayment: (id: string, payload: any) =>
    request<any>(`/super-admin/companies/${id}/payments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSettings: (id: string, payload: any) =>
    request<any>(`/super-admin/companies/${id}/settings`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // ---- Database-per-tenant provisioning ----
  provisioningStatus: (id: string) => request<any>(`/super-admin/companies/${id}/provisioning`),

  /** Resume a failed onboarding. Optionally re-supply database_uri / database_name / s3_bucket. */
  retryProvisioning: (id: string, payload: Record<string, any> = {}) =>
    request<any>(`/super-admin/companies/${id}/provisioning/retry`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  /** New one-time password-setup link for the company's first admin. */
  /** Move a company to another bucket (optionally in its own AWS account), copying existing files. */
  changeStorage: (id: string, payload: Record<string, any>) =>
    request<any>(`/super-admin/companies/${id}/storage`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  reissueAdminInvite: (id: string) =>
    request<{ invite_url: string; expires_at: string }>(`/super-admin/companies/${id}/admin-invite`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  savePlan: (key: string, payload: any) =>
    request<any>(`/super-admin/plans/${key}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // ---- Email Automation / Company Mailboxes ----
  emailMailboxes: () => request<any>('/super-admin/email/mailboxes'),

  companyEmailStatus: (companyId: string) =>
    request<any>(`/super-admin/companies/${companyId}/email/status`),

  connectCompanyEmail: (companyId: string, payload: any) =>
    request<any>(`/super-admin/companies/${companyId}/email/connect`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  disconnectCompanyEmail: (companyId: string, payload: { email?: string } = {}) =>
    request<any>(`/super-admin/companies/${companyId}/email/disconnect`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  testCompanyEmail: (companyId: string, payload: { email?: string } = {}) =>
    request<any>(`/super-admin/companies/${companyId}/email/test`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  syncCompanyEmail: (companyId: string, payload: { email?: string } = {}) =>
    request<any>(`/super-admin/companies/${companyId}/email/sync`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  companyEmailHistory: (
    companyId: string,
    params: Record<string, string | number | undefined> = {},
  ) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') query.set(key, String(value));
    });
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return request<any>(`/super-admin/companies/${companyId}/email/history${suffix}`);
  },
};
