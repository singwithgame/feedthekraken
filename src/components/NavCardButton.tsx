import React from 'react';
import { ArrowUp, ArrowUpLeft, ArrowUpRight } from 'lucide-react';
import { NavigationCard } from '../engine/types';
import { DIRECTION_LABELS, NAV_ACTION_LABELS } from '../engine/labels';

interface NavCardButtonProps {
  card: NavigationCard;
  onSelect?: () => void;
  disabled?: boolean;
  readOnly?: boolean;
}

/**
 * 항해 카드 1장 UI (색상 + 방향 화살표 + 특수 아이콘을 명확히 표시)
 * 색각 이상 사용자도 방향 화살표와 텍스트로 완벽히 구분할 수 있게 설계했습니다.
 */
export const NavCardButton: React.FC<NavCardButtonProps> = ({
  card,
  onSelect,
  disabled = false,
  readOnly = false,
}) => {
  const palette =
    card.direction === 'WEST'
      ? {
          border: 'border-rose-500/45 hover:border-rose-400',
          bg: 'bg-rose-500/10',
          text: 'text-rose-300',
          Icon: ArrowUpLeft,
        }
      : card.direction === 'NORTH'
        ? {
            border: 'border-amber-400/45 hover:border-amber-300',
            bg: 'bg-amber-500/10',
            text: 'text-amber-300',
            Icon: ArrowUp,
          }
        : {
            border: 'border-sky-400/45 hover:border-sky-300',
            bg: 'bg-sky-500/10',
            text: 'text-sky-300',
            Icon: ArrowUpRight,
          };

  const Icon = palette.Icon;

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 text-sm font-bold ${palette.text}`}>
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {DIRECTION_LABELS[card.direction]}
        </span>
      </div>
      <p className="mt-1.5 text-xs text-slate-300">
        효과: <strong className="text-slate-100">{NAV_ACTION_LABELS[card.action]}</strong>
      </p>
    </>
  );

  if (readOnly) {
    return (
      <div className={`rounded-xl border p-3.5 text-left ${palette.border} ${palette.bg}`}>
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={`min-h-20 w-full rounded-xl border p-3.5 text-left transition-all active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 ${palette.border} ${palette.bg}`}
    >
      {content}
    </button>
  );
};
