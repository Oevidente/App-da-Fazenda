import React from 'react';
import { ShieldAlert, X } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
}

export default function ConfirmModal({
  isOpen,
  title,
  description,
  onConfirm,
  onCancel,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  isDanger = true,
}: ConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/40 rounded-3xl p-6 max-w-sm w-full shadow-2xl text-gray-800 dark:text-[#FEF3DF] animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-start gap-4">
          <div className={`p-3 rounded-2xl shrink-0 ${isDanger ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-emerald-500/10 text-emerald-600 dark:text-[#C7E995]'}`}>
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-semibold text-gray-900 dark:text-[#FEF3DF] mb-1 leading-tight">
              {title}
            </h3>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/75 leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-5 mt-4 border-t border-gray-100 dark:border-[#00843D]/10">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-500 dark:text-[#FEF3DF]/60 hover:bg-emerald-100 dark:hover:bg-emerald-500/10 transition-all"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-5 py-2.5 text-xs font-semibold text-white rounded-xl transition-all shadow-md ${
              isDanger 
                ? 'bg-red-600 hover:bg-red-700 active:bg-red-800' 
                : 'bg-[#00843D] hover:bg-[#00843D]/95 active:bg-[#00843D]'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
