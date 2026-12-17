import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PrivacyShieldProps {
  /** 가림막에 표시될 안내 제목 */
  label: string;
  /** 보조 설명 */
  hint?: string;
  /**
   * 열람 방식:
   * - 'hold': 버튼을 꾹 누르는 동안만 표시 (단순 열람용 — 정체 확인, 수색 결과)
   * - 'toggle': 한 번 탭해 열어 선택하고 다시 가릴 수 있음 (한 손 모바일/마우스 카드 선택용)
   */
  mode?: 'hold' | 'toggle';
  /** 비밀 내용 (누르고 있거나 토글을 열었을 때만 노출) */
  children: React.ReactNode;
}

/**
 * 오프라인 모임 엿보기 방지용 프라이버시 쉴드 컴포넌트
 * - 단순 열람(hold)은 손을 떼면 즉시 가려지고,
 * - 카드/대상 선택(toggle)은 주변을 확인한 뒤 한 번 눌러 열고 조작할 수 있습니다.
 */
export const PrivacyShield: React.FC<PrivacyShieldProps> = ({
  label,
  hint,
  mode = 'hold',
  children,
}) => {
  const [isPeeking, setIsPeeking] = useState(false);

  const resolvedHint =
    hint ??
    (mode === 'hold'
      ? '버튼을 길게 누르는 동안에만 비밀 정보가 보입니다'
      : '주변에 보이지 않도록 확인한 뒤 눌러서 열고 선택하세요');

  return (
    <div className="rounded-2xl border border-white/10 bg-[#121B29] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-100">{label}</p>
          <p className="text-xs text-slate-400">{resolvedHint}</p>
        </div>
        {mode === 'toggle' ? (
          <button
            type="button"
            onClick={() => setIsPeeking((v) => !v)}
            aria-pressed={isPeeking}
            className={`inline-flex min-h-11 shrink-0 select-none items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              isPeeking
                ? 'bg-sky-500 text-slate-950'
                : 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            {isPeeking ? (
              <>
                <EyeOff className="h-4 w-4" aria-hidden="true" />
                다시 가리기
              </>
            ) : (
              <>
                <Eye className="h-4 w-4" aria-hidden="true" />
                눌러서 열기
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onPointerDown={() => setIsPeeking(true)}
            onPointerUp={() => setIsPeeking(false)}
            onPointerLeave={() => setIsPeeking(false)}
            onPointerCancel={() => setIsPeeking(false)}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                setIsPeeking(true);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                setIsPeeking(false);
              }
            }}
            aria-pressed={isPeeking}
            className={`inline-flex min-h-11 shrink-0 select-none items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              isPeeking
                ? 'bg-sky-500 text-slate-950'
                : 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            {isPeeking ? (
              <>
                <Eye className="h-4 w-4" aria-hidden="true" />
                열람 중
              </>
            ) : (
              <>
                <EyeOff className="h-4 w-4" aria-hidden="true" />
                꾹 눌러 확인
              </>
            )}
          </button>
        )}
      </div>

      {isPeeking ? (
        <div className="rounded-xl border border-white/10 bg-[#0B111A] p-3.5">{children}</div>
      ) : (
        <div className="flex min-h-20 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#0B111A]/80 px-4 py-5 text-center">
          <EyeOff className="mb-1.5 h-5 w-5 text-slate-500" aria-hidden="true" />
          <p className="text-xs text-slate-400">주변에 보이지 않도록 비밀 내용이 가려져 있습니다.</p>
        </div>
      )}
    </div>
  );
};
