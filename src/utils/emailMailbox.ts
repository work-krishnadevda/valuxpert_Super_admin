import type {
  ApiEmailHistoryItem,
  ApiEmailHistoryResponse,
  ApiEmailMailbox,
  ApiEmailStatus,
  EmailMailboxStatus,
} from '../types';

export function maskEmail(email?: string | null): string {
  if (!email) return '-';
  const trimmed = String(email).trim();
  const at = trimmed.indexOf('@');
  if (at <= 0) return '***';
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function parseChipList(value: string): string[] {
  return value
    .split(/[,;\n]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .filter((item, index, arr) => arr.indexOf(item) === index);
}

export function normalizeMailboxes(payload: unknown): ApiEmailMailbox[] {
  if (Array.isArray(payload)) return payload as ApiEmailMailbox[];
  if (payload && typeof payload === 'object') {
    const data = payload as Record<string, unknown>;
    if (Array.isArray(data.mailboxes)) return data.mailboxes as ApiEmailMailbox[];
    if (Array.isArray(data.items)) return data.items as ApiEmailMailbox[];
    if (Array.isArray(data.data)) return data.data as ApiEmailMailbox[];
  }
  return [];
}

export function getMailboxCompanyId(mailbox: ApiEmailMailbox): string {
  return String(mailbox.company_id || mailbox.companyId || '');
}

export function getMailboxCompanyName(mailbox: ApiEmailMailbox): string {
  return String(mailbox.company_name || mailbox.companyName || 'Unknown company');
}

export function getMailboxEmail(mailbox: ApiEmailMailbox): string {
  return String(mailbox.email || '');
}

export function getMailboxProvider(mailbox: ApiEmailMailbox): string {
  return String(mailbox.provider || '-');
}

export function getMailboxStatus(mailbox: ApiEmailMailbox | ApiEmailStatus | null | undefined): EmailMailboxStatus {
  if (!mailbox) return 'disconnected';
  if (mailbox.status) return mailbox.status;
  if ('connected' in mailbox) return mailbox.connected ? 'active' : 'disconnected';
  return 'disconnected';
}

export function getLastSync(mailbox: ApiEmailMailbox | ApiEmailStatus | null | undefined): string | undefined {
  return mailbox?.last_sync_at || mailbox?.lastSyncAt;
}

export function getLastError(mailbox: ApiEmailMailbox | ApiEmailStatus | null | undefined): string | undefined {
  return mailbox?.last_error || mailbox?.lastError || undefined;
}

export function normalizeEmailStatus(payload: unknown): ApiEmailStatus {
  if (!payload || typeof payload !== 'object') {
    return { connected: false, status: 'disconnected', mailboxes: [] };
  }
  const data = payload as ApiEmailStatus;
  const mailbox = data.mailbox || (Array.isArray(data.mailboxes) ? data.mailboxes[0] : null) || null;
  const status = data.status || mailbox?.status || (data.connected ? 'active' : 'disconnected');
  return {
    ...data,
    mailbox,
    status,
    email: data.email || mailbox?.email,
    provider: data.provider || mailbox?.provider,
    last_sync_at: data.last_sync_at || data.lastSyncAt || mailbox?.last_sync_at || mailbox?.lastSyncAt,
    last_error: data.last_error || data.lastError || mailbox?.last_error || mailbox?.lastError,
    allowed_domains: data.allowed_domains || data.allowedDomains || mailbox?.allowed_domains || mailbox?.allowedDomains,
    allowed_senders: data.allowed_senders || data.allowedSenders || mailbox?.allowed_senders || mailbox?.allowedSenders,
  };
}

export function normalizeHistoryResponse(payload: unknown): {
  items: ApiEmailHistoryItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
} {
  if (Array.isArray(payload)) {
    return { items: payload as ApiEmailHistoryItem[], total: payload.length, page: 1, limit: payload.length || 20, totalPages: 1 };
  }

  const data = (payload || {}) as ApiEmailHistoryResponse;
  const items = data.items || data.docs || data.data || [];
  const total = Number(data.total ?? data.totalDocs ?? items.length ?? 0);
  const page = Number(data.page ?? 1);
  const limit = Number(data.limit ?? 20);
  const totalPages = Number(data.pages ?? data.totalPages ?? Math.max(1, Math.ceil(total / (limit || 1))));

  return { items, total, page, limit, totalPages };
}

export function historyReceivedAt(item: ApiEmailHistoryItem): string | undefined {
  return item.received_at || item.receivedAt || item.created_at;
}

export function historyFrom(item: ApiEmailHistoryItem): string {
  return item.from || item.from_email || '-';
}

export function historyCaseId(item: ApiEmailHistoryItem): string {
  return item.case_id || item.caseId || '-';
}

export function historyError(item: ApiEmailHistoryItem): string {
  return item.error || item.error_message || '-';
}

export function historyProcessingTime(item: ApiEmailHistoryItem): string {
  const ms = item.processing_time_ms ?? item.processingTimeMs;
  if (ms === undefined || ms === null || Number.isNaN(Number(ms))) return '-';
  const value = Number(ms);
  if (value < 1000) return `${value} ms`;
  return `${(value / 1000).toFixed(1)} s`;
}
