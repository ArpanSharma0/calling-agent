import React from 'react';
import { useApp } from '../../context/AppContext';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        const styles: Record<string, { bg: string; border: string; text: string; iconColor: string }> = {
          success: { bg: 'var(--emerald-bg)',  border: 'rgba(42,92,64,0.25)',   text: 'var(--emerald)', iconColor: 'var(--emerald)' },
          error:   { bg: 'var(--rose-bg)',     border: 'rgba(158,55,48,0.25)',  text: 'var(--rose)',    iconColor: 'var(--rose)' },
          warning: { bg: 'var(--amber-bg)',    border: 'rgba(148,95,24,0.25)',  text: 'var(--amber)',   iconColor: 'var(--amber)' },
          info:    { bg: '#FFFFFF',            border: 'var(--border)',          text: 'var(--text-primary)', iconColor: 'var(--brown)' },
        };
        const s = styles[toast.type] || styles.info;
        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-3 p-4 rounded-xl shadow-lg"
            style={{ background: s.bg, border: `1px solid ${s.border}`, color: s.text }}
          >
            <span className="mt-0.5 shrink-0">
              {toast.type === 'success' && <CheckCircle2 className="w-4.5 h-4.5" style={{ color: s.iconColor }} />}
              {toast.type === 'error'   && <XCircle      className="w-4.5 h-4.5" style={{ color: s.iconColor }} />}
              {toast.type === 'warning' && <AlertTriangle className="w-4.5 h-4.5" style={{ color: s.iconColor }} />}
              {toast.type === 'info'    && <Info          className="w-4.5 h-4.5" style={{ color: s.iconColor }} />}
            </span>
            <div className="flex-1 text-sm font-semibold leading-snug">{toast.message}</div>
            <button
              onClick={() => removeToast(toast.id)}
              className="transition-opacity opacity-60 hover:opacity-100"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
