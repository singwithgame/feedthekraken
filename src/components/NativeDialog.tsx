import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface NativeDialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Modern Web Guidance 권장 네이티브 <dialog> 모달 래퍼
 * - showModal()을 사용하여 브라우저 기본 포커스 트랩, Esc 닫기, ::backdrop을 활용합니다.
 * - Safari 등 closedby 미지원 환경에서도 백드롭 외부 클릭 닫기를 안전하게 처리합니다.
 */
export const NativeDialog: React.FC<NativeDialogProps> = ({
  open,
  title,
  onClose,
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const rect = dialog.getBoundingClientRect();
    const isOutside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
    if (isOutside) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={handlePointerDown}
    >
      <div className="w-[min(92vw,30rem)] overflow-hidden rounded-2xl border border-white/12 bg-[#121B29] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-3.5">
          <h1 id={titleId} className="text-base font-bold text-slate-100">
            {title}
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="max-h-[70dvh] overflow-y-auto p-4">{children}</div>
      </div>
    </dialog>
  );
};
