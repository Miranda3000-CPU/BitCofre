import React from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

type AlertTone = 'info' | 'success' | 'warning' | 'danger';

interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

const ALERT_CLASSES: Record<AlertTone, string> = {
  info: 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/70 text-blue-900 dark:text-blue-200',
  success:
    'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200',
  warning:
    'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200',
  danger:
    'bg-red-50/80 dark:bg-red-950/30 border-red-200 dark:border-red-800/70 text-red-900 dark:text-red-200',
};

const ALERT_ICONS: Record<AlertTone, React.ReactNode> = {
  info: <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />,
  success: (
    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
  ),
  warning: <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />,
  danger: <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />,
};

export function Alert({ tone = 'info', title, children, className = '' }: AlertProps) {
  return (
    <div
      role="alert"
      className={`flex items-start gap-3 p-4 rounded-xl border text-sm ${ALERT_CLASSES[tone]} ${className}`}
    >
      {ALERT_ICONS[tone]}
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold mb-1">{title}</p>}
        <div className="text-xs leading-relaxed opacity-90">{children}</div>
      </div>
    </div>
  );
}
