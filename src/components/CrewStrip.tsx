import React from 'react';
import {
  Anchor,
  Compass,
  Crosshair,
  Moon,
  ShieldCheck,
  Skull,
  VolumeX,
} from 'lucide-react';
import { GameState } from '../engine/types';
import { FACTION_LABELS, FLOGGING_LABELS } from '../engine/labels';

interface CrewStripProps {
  state: GameState;
  /** 현재 화면을 보고 있는 플레이어 ID (공용 보드에서는 null) */
  viewerId: string | null;
  /** 공용 가로 보드용 컴팩트 그리드 모드 */
  boardMode?: boolean;
}

/**
 * 선원 현황 스트립 (공개 정보만 엄격히 표시)
 * - 공식 규칙 9쪽: 충성심 검증(MUTINY_VOTE) 중에는 타인의 총 개수가 비공개(? 표시)됩니다.
 * - 공식 규칙 11쪽: 선장의 이력(navHistoryCount)은 공개 정보로 표시됩니다.
 * - 비밀 세력(해적 동료 등)은 절대로 이 바깥 화면에 노출하지 않으며,
 *   오직 프라이버시 쉴드 안에서만 확인하도록 격리했습니다.
 */
export const CrewStrip: React.FC<CrewStripProps> = ({
  state,
  viewerId,
  boardMode = false,
}) => {
  const isGameOver = state.phase === 'GAME_OVER';
  const hideGuns = state.phase === 'MUTINY_VOTE';

  return (
    <section aria-label="선원 현황">
      <ul
        className={`grid gap-1.5 ${
          boardMode
            ? state.players.length > 8
              ? 'grid-cols-3'
              : 'grid-cols-2'
            : 'grid-cols-2'
        }`}
      >
        {state.players.map((p) => {
          const isCaptain = p.id === state.captainId;
          const isLieutenant = p.id === state.lieutenantId;
          const isNavigator = p.id === state.navigatorId;
          const isMe = p.id === viewerId;
          const showGunNumber = !hideGuns || (isMe && !boardMode);

          return (
            <li
              key={p.id}
              className={`rounded-xl border transition-colors ${
                boardMode ? 'px-2.5 py-2' : 'px-2.5 py-2'
              } ${
                !p.isAlive
                  ? 'border-white/5 bg-[#0D131D]/60 opacity-50'
                  : isCaptain
                    ? 'border-amber-400/45 bg-amber-500/8'
                    : isLieutenant || isNavigator
                      ? 'border-sky-400/35 bg-sky-500/8'
                      : isMe
                        ? 'border-white/25 bg-[#162234]'
                        : 'border-white/8 bg-[#121B29]'
              }`}
            >
              {/* 이름 + 총 개수 */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1">
                  <span
                    className={`truncate text-xs font-semibold sm:text-sm ${
                      !p.isAlive ? 'line-through text-slate-500' : 'text-slate-100'
                    }`}
                  >
                    {p.name}
                  </span>
                  {isMe && (
                    <span className="shrink-0 rounded bg-white/12 px-1 py-0.5 text-[10px] font-semibold text-slate-200">
                      나
                    </span>
                  )}
                </div>

                {/* 보유 총 개수 (충성심 검증 중 비공개) */}
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#0B111A] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-300"
                  aria-label={showGunNumber ? `총 ${p.guns}정` : '충성심 검증 중 비공개'}
                >
                  <Crosshair className="h-3 w-3 text-slate-400" aria-hidden="true" />
                  {showGunNumber ? p.guns : '?'}
                </span>
              </div>

              {/* 공개 직책 및 규칙 상태 뱃지 */}
              <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] font-medium">
                {isCaptain && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-amber-300">
                    <Anchor className="h-2.5 w-2.5" aria-hidden="true" />
                    선장
                  </span>
                )}
                {isLieutenant && (
                  <span className="rounded-full bg-sky-400/20 px-1.5 py-0.5 text-sky-300">
                    부선장
                  </span>
                )}
                {isNavigator && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-cyan-400/20 px-1.5 py-0.5 text-cyan-200">
                    <Compass className="h-2.5 w-2.5" aria-hidden="true" />
                    항해사
                  </span>
                )}
                {p.navHistoryCount > 0 && (
                  <span className="rounded-full bg-white/8 px-1.5 py-0.5 tabular-nums text-slate-300">
                    이력 {p.navHistoryCount}
                  </span>
                )}
                {p.isOffDuty && p.isAlive && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-700/80 px-1.5 py-0.5 text-slate-300">
                    <Moon className="h-2.5 w-2.5" aria-hidden="true" />
                    비번
                  </span>
                )}
                {p.isMuted && p.isAlive && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/20 px-1.5 py-0.5 text-rose-300">
                    <VolumeX className="h-2.5 w-2.5" aria-hidden="true" />
                    혀 잘림
                  </span>
                )}
                {p.isUnconvertible && p.isAlive && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                    <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                    개종 불가
                  </span>
                )}
                {p.floggingReveal && (
                  <span className="rounded-full bg-violet-500/20 px-1.5 py-0.5 text-violet-300">
                    {FLOGGING_LABELS[p.floggingReveal]}
                  </span>
                )}
                {!p.isAlive && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-800 px-1.5 py-0.5 text-slate-400">
                    <Skull className="h-2.5 w-2.5" aria-hidden="true" />
                    탈락
                  </span>
                )}
                {isGameOver && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-semibold ${
                      p.faction === 'SAILOR'
                        ? 'bg-sky-500/20 text-sky-300'
                        : p.faction === 'PIRATE'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {p.faction !== p.initialFaction
                      ? `${FACTION_LABELS[p.initialFaction]}→${FACTION_LABELS[p.faction]}`
                      : FACTION_LABELS[p.faction]}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
