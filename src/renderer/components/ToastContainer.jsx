import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function ToastContainer() {
  const { toasts, removeToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';
        const bg = isSuccess
          ? 'bg-emerald-900 text-white border-emerald-700'
          : isError
          ? 'bg-red-900 text-white border-red-700'
          : 'bg-slate-900 text-white border-slate-700';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-lg shadow-lg border text-sm ${bg}`}
          >
            {isSuccess ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-300" />
            ) : isError ? (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-300" />
            ) : (
              <Info className="w-4 h-4 mt-0.5 shrink-0 text-blue-300" />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-white/70 hover:text-white"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
