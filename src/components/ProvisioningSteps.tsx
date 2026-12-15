import { CheckCircle2, Circle, Loader2, XCircle } from 'lucide-react';
import { cn } from '../utils';

export type ProvisioningStep = {
  key: string;
  status: 'pending' | 'running' | 'done' | 'failed';
  attempts?: number;
  lastError?: string | null;
};

const LABELS: Record<string, string> = {
  validate_details: 'Validate company details',
  store_database_secret: 'Store DB credentials (encrypted)',
  validate_database: 'Validate dedicated database',
  prepare_s3_bucket: 'Create / validate private S3 bucket',
  initialize_database: 'Create collections, indexes, default roles',
  create_initial_admin: 'Create first admin + invite link',
  activate: 'Activate company',
};

export function ProvisioningSteps({ steps }: { steps?: ProvisioningStep[] | null }) {
  if (!steps?.length) return null;
  return (
    <ol className="space-y-2">
      {steps.map((step) => (
        <li
          key={step.key}
          className={cn(
            'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
            step.status === 'failed' ? 'border-red-200 bg-red-50' : 'border-pine/10 bg-butter',
          )}
        >
          <span className="mt-0.5 shrink-0">
            {step.status === 'done' && <CheckCircle2 size={18} className="text-green-600" />}
            {step.status === 'failed' && <XCircle size={18} className="text-red-600" />}
            {step.status === 'running' && <Loader2 size={18} className="animate-spin text-pine" />}
            {step.status === 'pending' && <Circle size={18} className="text-pine/30" />}
          </span>
          <span className="min-w-0">
            <strong className="block text-pine">{LABELS[step.key] || step.key}</strong>
            {step.lastError ? (
              <span className="block break-words font-bold text-red-700">{step.lastError}</span>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

export const TENANT_STATUS_STYLES: Record<string, string> = {
  active: 'bg-green-100 text-green-800 border-green-200',
  suspended: 'bg-amber-100 text-amber-800 border-amber-200',
  provisioning: 'bg-blue-100 text-blue-800 border-blue-200',
  failed: 'bg-red-100 text-red-800 border-red-200',
};
