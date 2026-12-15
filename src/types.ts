export type SubscriptionPlan = 'Starter' | 'Business' | 'Enterprise';
export type TenantStatus = 'Active' | 'Suspended' | 'Deleted';

export interface Tenant {
  id: string;
  tenant_id: string;
  companyName: string;
  address?: string;
  gstNumber?: string;
  ownerName?: string;
  contactEmail?: string;
  adminEmail: string;
  status: TenantStatus;
  plan: SubscriptionPlan;
  usersCount: number;
  employeesCount: number;
  monthlyRevenue: number;
  features: string[];
  createdAt: string;
}

export interface DashboardStats {
  totalCompanies: number;
  activeCompanies: number;
  suspendedCompanies: number;
  totalEmployees: number;
  totalActiveUsers: number;
  monthlyRevenue: number;
  totalBillingAmount?: number;
  totalPaymentReceived?: number;
  totalPaymentPending?: number;
}

export interface ApiCompany {
  _id: string;
  tenant_id: string;
  name: string;
  display_name?: string;
  description?: string;
  /** Registry status (database-per-tenant): provisioning/failed while being set up. */
  status: 'active' | 'suspended' | 'deleted' | 'provisioning' | 'failed';
  /** Real Company document id inside the tenant's own DB (null while provisioning). */
  company_id?: string | null;
  tenant_slug?: string;
  company_code?: string;
  /** Generated company login URL: https://login.valuxpert.in/#/t/{slug} */
  login_url?: string;
  isolation_mode?: 'dedicated' | 'legacy_shared';
  /** True when the tenant database could not be reached. */
  unreachable?: boolean;
  /** Public registry snapshot (no secrets): provisioning steps, invite status. */
  registry?: any;
  admin_contact?: {
    name?: string;
    email?: string;
    personal_email?: string;
    mobile?: string;
    login_url?: string;
    /** @deprecated plaintext passwords are no longer returned by the backend */
    password?: string;
    user_id?: string;
  };
  features?: string[];
  subscription?: {
    plan_key?: string;
    plan_name?: string;
    status?: string;
    start_date?: string;
    renewal_date?: string;
    payment_status?: string;
  };
  limits?: {
    max_users?: number;
    max_employees?: number;
    storage_mb?: number;
    api_calls_per_month?: number;
  };
  billing?: {
    price_per_employee?: number;
    start_date?: string;
    end_date?: string;
  };
  created_at?: string;
  updated_at?: string;
  deleted_at?: string;
  delete_history?: {
    reason?: string;
    actor_email?: string;
    actor_id?: string;
    deleted_at?: string;
  } | null;
}

export interface ApiPlan {
  _id?: string;
  key: string;
  name: string;
  description?: string;
  allowed_modules: string[];
  limits: {
    max_employees?: number;
    max_users?: number;
    storage_mb?: number;
    api_calls_per_month?: number;
  };
  feature_access?: Record<string, boolean>;
  monthly_price?: number;
  is_active?: boolean;
}

export interface ApiFeature {
  key: string;
  name: string;
  description: string;
}

export interface ApiAuditLog {
  _id: string;
  tenant_id?: string;
  company_name?: string;
  action: string;
  entity_type?: string;
  entity_id?: string;
  actor_email?: string;
  description?: string;
  metadata?: Record<string, any>;
  created_at?: string;
}

export interface CompanyBillingSummary {
  pricePerEmployee: number;
  employeeCount: number;
  startDate?: string;
  endDate?: string;
  billingDays: number;
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  overpaidAmount: number;
}

export interface CompanyPayment {
  _id: string;
  amount: number;
  payment_date?: string;
  payment_mode?: string;
  note?: string;
  received_by_name?: string;
  received_by_email?: string;
  created_at?: string;
}

export type EmailProvider = 'imap' | 'gmail';
export type EmailMailboxStatus = 'active' | 'disconnected' | 'error' | 'pending' | string;
export type EmailHistoryStatus =
  | 'processed'
  | 'duplicate'
  | 'rejected'
  | 'failed'
  | 'unparsed'
  | string;

export interface ApiEmailMailbox {
  _id?: string;
  company_id?: string;
  companyId?: string;
  company_name?: string;
  companyName?: string;
  tenant_id?: string;
  email?: string;
  provider?: EmailProvider | string;
  status?: EmailMailboxStatus;
  last_sync_at?: string;
  lastSyncAt?: string;
  last_error?: string;
  lastError?: string;
  allowed_domains?: string[];
  allowedDomains?: string[];
  allowed_senders?: string[];
  allowedSenders?: string[];
  imap_host?: string;
  imapHost?: string;
  imap_port?: number;
  imapPort?: number;
  imap_secure?: boolean;
  imapSecure?: boolean;
  connected_at?: string;
  updated_at?: string;
}

export interface ApiEmailStatus {
  connected?: boolean;
  status?: EmailMailboxStatus;
  email?: string;
  provider?: EmailProvider | string;
  last_sync_at?: string;
  lastSyncAt?: string;
  last_error?: string;
  lastError?: string;
  allowed_domains?: string[];
  allowedDomains?: string[];
  allowed_senders?: string[];
  allowedSenders?: string[];
  mailbox?: ApiEmailMailbox | null;
  mailboxes?: ApiEmailMailbox[];
}

export interface ApiEmailHistoryItem {
  _id?: string;
  received_at?: string;
  receivedAt?: string;
  from?: string;
  from_email?: string;
  subject?: string;
  status?: EmailHistoryStatus;
  case_id?: string;
  caseId?: string;
  error?: string;
  error_message?: string;
  processing_time_ms?: number;
  processingTimeMs?: number;
  created_at?: string;
}

export interface ApiEmailHistoryResponse {
  data?: ApiEmailHistoryItem[];
  items?: ApiEmailHistoryItem[];
  docs?: ApiEmailHistoryItem[];
  total?: number;
  totalDocs?: number;
  page?: number;
  limit?: number;
  pages?: number;
  totalPages?: number;
}

export interface ConnectEmailMailboxPayload {
  email: string;
  provider: EmailProvider;
  imapHost?: string;
  imapPort?: number;
  imapSecure?: boolean;
  imapPassword?: string;
  accessToken?: string;
  refreshToken?: string;
  tokenExpiry?: string;
  allowedDomains?: string[];
  allowedSenders?: string[];
}
