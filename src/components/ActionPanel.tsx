import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Eye,
  LifeBuoy,
  ShieldAlert,
  Trophy,
} from 'lucide-react';
import { GameAction, GameState } from '../engine/types';
import {
  CULT_RITUAL_DESCRIPTIONS,
  CULT_RITUAL_LABELS,
  FACTION_LABELS,
  MAP_ACTION_DESCRIPTIONS,
  MAP_ACTION_LABELS,
  WINNER_LABELS,
} from '../engine/labels';
import {
  getConvertibleTargets,
  getEligibleCrewCandidates,
  getEmergencyNavigatorCandidates,
  getMapActionTargets,
} from '../engine/reducer';
import { PrivacyShield } from './PrivacyShield';
import { NavCardButton } from './NavCardButton';

interface ActionPanelProps {
  state: GameState;
  viewerId: string;
  onDispatch: (action: GameAction) => void;
  onExitHome: () => void;
}

/**
 * 단계별 단일 행동 포커스(One-Action Focus) 컨트롤러
 * - 현재 단계에서 viewerId가 수행할 수 있는 유효한 행동만 활성화합니다.
 * - 비밀 정보(세력, 항해 카드, 광신도 의식)는 모두 PrivacyShield 안에서만 열람·선택합니다.
 */
export const ActionPanel: React.FC<ActionPanelProps> = ({
  state,
  viewerId,
  onDispatch,
  onExitHome,
}) => {
  const viewer = state.players.find((p) => p.id === viewerId);

  const [selectedLt, setSelectedLt] = useState<string>('');
  const [selectedNav, setSelectedNav] = useState<string>('');
  const [mutinyGuns, setMutinyGuns] = useState<number>(0);
  const [confirmJump, setConfirmJump] = useState<boolean>(false);
  const [stashDist, setStashDist] = useState<Record<string, number>>({});

  useEffect(() => {
    setSelectedLt('');
    setSelectedNav('');
    setMutinyGuns(0);
    setConfirmJump(false);
    setStashDist({});
  }, [state.phase, state.round, state.captainId, state.activeCultRitual]);

  if (!viewer) return null;

  const captain = state.players.find((p) => p.id === state.captainId);
  const lt = state.players.find((p) => p.id === state.lieutenantId);
  const nav = state.players.find((p) => p.id === state.navigatorId);

  // 0. 게임 종료 화면
  if (state.phase === 'GAME_OVER' && state.winner) {
    const winTone =
      state.winner === 'SAILOR'
        ? 'border-sky-400/40 bg-sky-500/10 text-sky-300'
        : state.winner === 'PIRATE'
          ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
          : 'border-amber-400/40 bg-amber-500/10 text-amber-300';

    return (
      <section className={`rounded-2xl border p-5 ${winTone}`}>
        <div className="flex items-center gap-2.5">
          <Trophy className="h-6 w-6 shrink-0" aria-hidden="true" />
          <h2 className="text-lg font-bold">{WINNER_LABELS[state.winner]}</h2>
        </div>
        <p className="mt-2 text-sm text-slate-200">{state.winReason}</p>
        <p className="mt-1.5 text-xs text-slate-400">
          전체 세력 공개 및 기록 저장이 완료되었습니다.
        </p>
        <button
          type="button"
          onClick={onExitHome}
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-white"
        >
          홈으로 돌아가기
        </button>
      </section>
    );
  }

  // 1. 초기 세력 확인 단계
  if (state.phase === 'ROLE_REVEAL') {
    const pirateAllies =
      viewer.initialFaction === 'PIRATE'
        ? state.players.filter((p) => p.initialFaction === 'PIRATE' && p.id !== viewer.id)
        : [];
    const goalText =
      viewer.faction === 'SAILOR'
        ? '배를 동쪽 [블루워터 베이]로 인도하면 승리합니다.'
        : viewer.faction === 'PIRATE'
          ? '배를 서쪽 [크림슨 코브]로 이끌면 승리합니다.'
          : '배를 북쪽 [크라켄의 영역]으로 이끌거나, 광신도 우두머리가 크라켄의 제물이 되면 승리합니다.';

    const confirmedCount = state.players.filter((p) => p.hasSeenRole).length;

    return (
      <section className="space-y-3">
        <PrivacyShield
          label="내 세력 확인"
          hint="버튼을 길게 누르는 동안에만 표시됩니다"
        >
          <div className="space-y-2">
            <p className="text-xs text-slate-400">당신의 세력</p>
            <p
              className={`text-xl font-extrabold ${
                viewer.faction === 'SAILOR'
                  ? 'text-sky-400'
                  : viewer.faction === 'PIRATE'
                    ? 'text-rose-400'
                    : 'text-amber-400'
              }`}
            >
              {FACTION_LABELS[viewer.faction]}
            </p>
            <p className="text-xs leading-relaxed text-slate-300">{goalText}</p>
            {viewer.initialFaction === 'PIRATE' && (
              <div className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                {pirateAllies.length > 0 ? (
                  <>
                    해적 동료:{' '}
                    <strong>{pirateAllies.map((a) => a.name).join(', ')}</strong>
                  </>
                ) : (
                  '단독 해적입니다.'
                )}
              </div>
            )}
          </div>
        </PrivacyShield>

        {!viewer.hasSeenRole ? (
          <button
            type="button"
            onClick={() => onDispatch({ type: 'CONFIRM_ROLE', playerId: viewer.id })}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            세력 확인 완료 ({confirmedCount}/{state.players.length})
          </button>
        ) : (
          <div className="rounded-xl border border-white/8 bg-[#121B29] p-4 text-center text-xs text-slate-400">
            다른 선원들의 확인을 기다리는 중입니다 ({confirmedCount}/{state.players.length})
          </div>
        )}
      </section>
    );
  }

  // 2. 항해 팀 임명 단계 (선장 전용)
  if (state.phase === 'APPOINT_CREW') {
    if (viewer.id !== state.captainId) {
      return (
        <section className="rounded-2xl border border-white/10 bg-[#121B29] p-4">
          <p className="text-sm font-semibold text-slate-100">
            선장 <span className="text-amber-300">{captain?.name}</span>님이 항해 팀을 임명하는 중입니다
          </p>
          <p className="mt-1 text-xs text-slate-400">
            부선장과 항해사가 정해지면 충성심 검증(반란 기준 {state.mutinyThreshold}정)이 시작됩니다.
          </p>
        </section>
      );
    }

    const { candidates, offDutyWaived } = getEligibleCrewCandidates(state);
    const eligibleIds = new Set(candidates.map((c) => c.id));
    const canSubmit = Boolean(selectedLt && selectedNav && selectedLt !== selectedNav);

    return (
      <section className="space-y-3 rounded-2xl border border-amber-400/30 bg-[#121B29] p-4">
        <div>
          <h2 className="text-sm font-bold text-amber-300">
            항해 팀 임명 — 부선장과 항해사를 1명씩 선택하세요
          </h2>
          {offDutyWaived && (
            <p className="mt-1 text-xs text-slate-400">
              임명 가능한 인원이 부족해 비번 제한이 자동 해제되었습니다.
            </p>
          )}
        </div>

        <div className="space-y-2">
          {state.players
            .filter((p) => p.id !== state.captainId)
            .map((p) => {
              const isEligible = eligibleIds.has(p.id);
              const reason = !p.isAlive
                ? '탈락'
                : p.isOffDuty && !offDutyWaived
                  ? '비번'
                  : null;
              const isLt = selectedLt === p.id;
              const isNav = selectedNav === p.id;

              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                    !isEligible
                      ? 'border-white/5 bg-[#0B111A]/60 opacity-50'
                      : 'border-white/10 bg-[#0B111A]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">{p.name}</p>
                    {reason && <p className="text-[11px] text-slate-400">{reason}</p>}
                  </div>

                  {isEligible ? (
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLt(isLt ? '' : p.id);
                          if (selectedNav === p.id) setSelectedNav('');
                        }}
                        aria-pressed={isLt}
                        className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isLt
                            ? 'bg-sky-500 text-slate-950'
                            : 'border border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        부선장
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedNav(isNav ? '' : p.id);
                          if (selectedLt === p.id) setSelectedLt('');
                        }}
                        aria-pressed={isNav}
                        className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isNav
                            ? 'bg-cyan-400 text-slate-950'
                            : 'border border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        항해사
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-500">임명 불가</span>
                  )}
                </div>
              );
            })}
        </div>

        <button
          type="button"
          disabled={!canSubmit}
          onClick={() =>
            onDispatch({
              type: 'APPOINT_CREW',
              playerId: viewer.id,
              lieutenantId: selectedLt,
              navigatorId: selectedNav,
            })
          }
          className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
        >
          항해 팀 확정 및 충성심 검증 시작
        </button>
      </section>
    );
  }

  // 3. 충성심 검증 (반란 투표)
  if (state.phase === 'MUTINY_VOTE') {
    const requiredVoters = state.players.filter(
      (p) => p.isAlive && p.id !== state.captainId
    );
    const submittedCount = requiredVoters.filter(
      (p) => state.mutinyVotes[p.id] !== undefined
    ).length;

    const alreadyVoted = state.mutinyVotes[viewer.id] !== undefined;
    const isCaptain = viewer.id === state.captainId;

    if (isCaptain || !viewer.isAlive || alreadyVoted) {
      return (
        <section className="rounded-2xl border border-white/10 bg-[#121B29] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-100">충성심 검증 진행 중</h2>
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-200">
              {submittedCount} / {requiredVoters.length}명 완료
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            {isCaptain
              ? '선장은 반란 투표에 참여하지 않습니다.'
              : !viewer.isAlive
                ? '탈락 상태이므로 투표 결과를 관전합니다.'
                : '제출 완료 — 전원 제출 시 동시 공개됩니다.'}
          </p>
        </section>
      );
    }

    return (
      <section className="space-y-3 rounded-2xl border border-rose-500/35 bg-[#121B29] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-rose-300">
            충성심 검증 — 사용할 총 선택
          </h2>
          <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-rose-200">
            반란 기준 {state.mutinyThreshold}정
          </span>
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          항해 팀: 선장 <strong>{captain?.name}</strong> · 부선장 <strong>{lt?.name}</strong> · 항해사{' '}
          <strong>{nav?.name}</strong>
        </p>

        {viewer.isMuted && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>혀 잘림 상태:</strong> 반란 총합에는 기여하지만 새 선장 선출 집계에서는
              0정으로 간주됩니다.
            </span>
          </div>
        )}

        <div>
          <p className="mb-2 text-xs text-slate-400">
            제출할 총 수 (내 보유 총: <strong className="text-slate-100">{viewer.guns}정</strong>)
          </p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {Array.from({ length: viewer.guns + 1 }, (_, n) => (
              <button
                key={n}
                type="button"
                onClick={() => setMutinyGuns(n)}
                aria-pressed={mutinyGuns === n}
                className={`min-h-11 rounded-xl border text-sm font-bold tabular-nums transition-colors ${
                  mutinyGuns === n
                    ? 'border-rose-400 bg-rose-500 text-white'
                    : 'border-white/12 bg-[#0B111A] text-slate-200 hover:bg-white/10'
                }`}
              >
                {n}정
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onDispatch({
              type: 'SUBMIT_MUTINY_VOTE',
              playerId: viewer.id,
              guns: mutinyGuns,
            })
          }
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-rose-400"
        >
          <Crosshair className="h-4 w-4" aria-hidden="true" />
          {mutinyGuns === 0 ? '0정 (반란 안 함) 제출' : `총 ${mutinyGuns}정 비밀 제출`}
        </button>
      </section>
    );
  }

  // 3-1. 반란 동률 연쇄 탈락 지명
  if (state.phase === 'MUTINY_TIEBREAK') {
    const eliminator = state.players.find((p) => p.id === state.mutinyTieEliminatorId);
    if (viewer.id !== state.mutinyTieEliminatorId) {
      return (
        <section className="rounded-2xl border border-rose-500/30 bg-[#121B29] p-4">
          <p className="text-sm font-semibold text-rose-300">
            반란 동률 — [{eliminator?.name}]님이 후보 중 제외할 1명을 고르는 중입니다.
          </p>
        </section>
      );
    }

    return (
      <section className="space-y-3 rounded-2xl border border-rose-500/35 bg-[#121B29] p-4">
        <div>
          <h2 className="text-sm font-bold text-rose-300">
            반란 동률 연쇄 탈락 — 후보에서 제외할 1명을 선택하세요
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            마지막까지 남는 1명이 새로운 선장이 됩니다.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {state.mutinyTieCandidates.map((cid) => {
            const p = state.players.find((x) => x.id === cid);
            if (!p) return null;
            return (
              <button
                key={cid}
                type="button"
                onClick={() =>
                  onDispatch({
                    type: 'RESOLVE_MUTINY_TIE',
                    playerId: viewer.id,
                    eliminatedPlayerId: cid,
                  })
                }
                className="min-h-12 rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-200 transition-colors hover:bg-rose-500/20"
              >
                {p.name} 제외하기
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  // 4. 선장 카드 선택
  if (state.phase === 'CAPTAIN_DRAW') {
    if (viewer.id !== state.captainId) {
      return (
        <section className="rounded-2xl border border-white/10 bg-[#121B29] p-4">
          <p className="text-sm font-semibold text-slate-100">
            선장 <span className="text-amber-300">{captain?.name}</span>님이 항해 카드를 선택 중입니다
          </p>
        </section>
      );
    }

    return (
      <PrivacyShield
        mode="toggle"
        label="선장 항해 카드 (2장 중 1장 선택)"
        hint="선택한 1장은 항해일지에 넣고, 나머지는 심해에 버립니다"
      >
        <div className="grid gap-2.5">
          {state.pendingDrawCards.map((card) => (
            <NavCardButton
              key={card.id}
              card={card}
              onSelect={() =>
                onDispatch({
                  type: 'CAPTAIN_CHOOSE_CARD',
                  playerId: viewer.id,
                  chosenCardId: card.id,
                })
              }
            />
          ))}
        </div>
      </PrivacyShield>
    );
  }

  // 5. 부선장 카드 선택
  if (state.phase === 'LIEUTENANT_DRAW') {
    if (viewer.id !== state.lieutenantId) {
      return (
        <section className="rounded-2xl border border-white/10 bg-[#121B29] p-4">
          <p className="text-sm font-semibold text-slate-100">
            부선장 <span className="text-sky-300">{lt?.name}</span>님이 항해 카드를 선택 중입니다
          </p>
        </section>
      );
    }

    return (
      <PrivacyShield
        mode="toggle"
        label="부선장 항해 카드 (2장 중 1장 선택)"
        hint="선택한 카드는 선장 카드와 섞여 항해사에게 전달됩니다"
      >
        <div className="grid gap-2.5">
          {state.pendingDrawCards.map((card) => (
            <NavCardButton
              key={card.id}
              card={card}
              onSelect={() =>
                onDispatch({
                  type: 'LIEUTENANT_CHOOSE_CARD',
                  playerId: viewer.id,
                  chosenCardId: card.id,
                })
              }
            />
          ))}
        </div>
      </PrivacyShield>
    );
  }

  // 6. 항해사 최종 결정 (또는 명령 거부 투신)
  if (state.phase === 'NAVIGATOR_DECIDE') {
    if (viewer.id !== state.navigatorId) {
      return (
        <section className="rounded-2xl border border-white/10 bg-[#121B29] p-4">
          <p className="text-sm font-semibold text-slate-100">
            항해사 <span className="text-cyan-300">{nav?.name}</span>님이 최종 항로를 결정 중입니다
          </p>
        </section>
      );
    }

    return (
      <section className="space-y-3">
        <PrivacyShield
          mode="toggle"
          label="항해사 최종 결정 (2장 중 1장 실행)"
          hint="실행할 항해 카드 1장을 선택하세요"
        >
          <div className="grid gap-2.5">
            {state.logbookCards.map((card) => (
              <NavCardButton
                key={card.id}
                card={card}
                onSelect={() =>
                  onDispatch({
                    type: 'NAVIGATOR_CHOOSE_CARD',
                    playerId: viewer.id,
                    chosenCardId: card.id,
                  })
                }
              />
            ))}
          </div>
        </PrivacyShield>

        <div className="rounded-xl border border-rose-500/25 bg-[#121B29] p-3.5">
          {!confirmJump ? (
            <button
              type="button"
              onClick={() => setConfirmJump(true)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <LifeBuoy className="h-4 w-4" aria-hidden="true" />
              명령 거부 및 바다로 뛰어내리기 (즉시 탈락 · 긴급 항해)
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-xs leading-relaxed text-rose-200">
                2장을 모두 심해에 버리고 즉시 탈락하며, 선장이 긴급 항해사를 임명해 반란 없이
                재항해합니다. (광신도 우두머리가 투신해도 승리하지 않습니다.)
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmJump(false)}
                  className="min-h-10 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onDispatch({
                      type: 'NAVIGATOR_JUMP_OVERBOARD',
                      playerId: viewer.id,
                    })
                  }
                  className="min-h-10 flex-1 rounded-lg bg-rose-500 px-3 text-xs font-bold text-white"
                >
                  명령 거부 확정
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  // 6-1. 긴급 항해사 임명
  if (state.phase === 'EMERGENCY_NAVIGATOR_PICK') {
    if (viewer.id !== state.captainId) {
      return (
        <section className="rounded-2xl border border-rose-500/35 bg-[#121B29] p-4">
          <p className="text-sm font-bold text-rose-300">
            긴급 항해 — 선장({captain?.name})이 긴급 항해사를 임명 중입니다
          </p>
          <p className="mt-1 text-xs text-slate-400">
            현 부선장({lt?.name}) 유지 · 반란 없이 즉시 재항해
          </p>
        </section>
      );
    }

    const emergencyTargets = getEmergencyNavigatorCandidates(state);
    return (
      <section className="space-y-3 rounded-2xl border border-rose-500/40 bg-[#121B29] p-4">
        <div>
          <h2 className="text-sm font-bold text-rose-300">
            긴급 항해사 임명 (비번 허용 · 반란 없음)
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            부선장(<strong>{lt?.name}</strong>)과 함께 즉시 항해를 재개할 선원을 선택하세요.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {emergencyTargets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() =>
                onDispatch({
                  type: 'PICK_EMERGENCY_NAVIGATOR',
                  playerId: viewer.id,
                  navigatorId: t.id,
                })
              }
              className="min-h-11 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-left text-sm font-semibold text-rose-100 hover:bg-rose-500/20"
            >
              {t.name}
              {t.isOffDuty ? ' (비번 허용)' : ''}
            </button>
          ))}
        </div>
      </section>
    );
  }

  // 7. 지도 행동 해결
  if (state.phase === 'MAP_ACTION' && state.pendingMapAction) {
    const mapAction = state.pendingMapAction;
    if (viewer.id !== state.captainId) {
      return (
        <section className="rounded-2xl border border-amber-400/30 bg-[#121B29] p-4">
          <p className="text-sm font-bold text-amber-300">
            지도 행동 [{MAP_ACTION_LABELS[mapAction]}]
          </p>
          <p className="mt-1 text-xs text-slate-300">
            선장 <strong>{captain?.name}</strong>님이 대상을 선택하고 있습니다.
          </p>
        </section>
      );
    }

    const targets = getMapActionTargets(state);

    return (
      <section className="space-y-3 rounded-2xl border border-amber-400/40 bg-[#121B29] p-4">
        <div>
          <h2 className="text-sm font-bold text-amber-300">
            지도 행동: {MAP_ACTION_LABELS[mapAction]}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            {MAP_ACTION_DESCRIPTIONS[mapAction]}
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {targets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() =>
                onDispatch({
                  type: 'RESOLVE_MAP_ACTION',
                  playerId: viewer.id,
                  targetPlayerId: t.id,
                })
              }
              className="min-h-11 rounded-xl border border-white/12 bg-[#0B111A] px-3.5 py-2.5 text-left text-sm font-semibold text-slate-100 hover:border-amber-400/60 hover:bg-amber-500/10"
            >
              {t.name} 선택
            </button>
          ))}
        </div>
      </section>
    );
  }

  // 8. 항해 카드 행동 (인어 / 망원경)
  if (state.phase === 'NAV_CARD_ACTION' && state.navActionSubPhase) {
    const actor = state.players.find((p) => p.id === state.navActionActorId);
    const isActor = viewer.id === state.navActionActorId;

    if (!isActor) {
      return (
        <section className="rounded-2xl border border-white/10 bg-[#121B29] p-4">
          <p className="text-sm font-semibold text-slate-100">
            <span className="text-rose-300">{actor?.name}</span>님이 항해 카드 행동을 진행 중입니다
          </p>
        </section>
      );
    }

    if (
      state.navActionSubPhase === 'MERMAID_PICK_PLAYER' ||
      state.navActionSubPhase === 'TELESCOPE_PICK_PLAYER'
    ) {
      const isMermaid = state.navActionSubPhase === 'MERMAID_PICK_PLAYER';
      const targets = getMapActionTargets(state);
      return (
        <section className="space-y-3 rounded-2xl border border-rose-500/35 bg-[#121B29] p-4">
          <h2 className="text-sm font-bold text-rose-300">
            {isMermaid
              ? '[인어] 최근 버려진 카드 3장을 볼 선원 지명'
              : '[망원경] 덱 맨 위 카드를 확인할 선원 지명'}
          </h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {targets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  onDispatch({
                    type: 'PICK_NAV_ACTION_TARGET',
                    playerId: viewer.id,
                    targetPlayerId: t.id,
                  })
                }
                className="min-h-11 rounded-xl border border-white/12 bg-[#0B111A] px-3.5 py-2.5 text-left text-sm font-semibold text-slate-100 hover:border-rose-400/60 hover:bg-rose-500/10"
              >
                {t.name} 지명
              </button>
            ))}
          </div>
        </section>
      );
    }

    if (state.navActionSubPhase === 'MERMAID_VIEW_CARDS') {
      return (
        <section className="space-y-3">
          <PrivacyShield
            label="[인어] 최근 심해 버림패 열람"
            hint="꾹 눌러서 확인하세요"
          >
            <div className="grid gap-2">
              {state.mermaidCards.map((c) => (
                <NavCardButton key={c.id} card={c} readOnly />
              ))}
            </div>
          </PrivacyShield>
          <button
            type="button"
            onClick={() =>
              onDispatch({ type: 'CONFIRM_MERMAID_VIEW', playerId: viewer.id })
            }
            className="min-h-12 w-full rounded-xl bg-rose-500 px-4 py-3 text-sm font-bold text-white"
          >
            확인 완료
          </button>
        </section>
      );
    }

    if (state.navActionSubPhase === 'TELESCOPE_DECIDE' && state.telescopeCard) {
      return (
        <section className="space-y-3">
          <PrivacyShield
            label="[망원경] 항해 덱 맨 위 카드"
            hint="꾹 눌러서 확인한 뒤 아래에서 선택하세요"
          >
            <NavCardButton card={state.telescopeCard} readOnly />
          </PrivacyShield>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                onDispatch({
                  type: 'RESOLVE_TELESCOPE',
                  playerId: viewer.id,
                  decision: 'KEEP',
                })
              }
              className="min-h-12 rounded-xl bg-sky-500 px-3 py-3 text-sm font-bold text-slate-950"
            >
              덱 맨 위에 유지
            </button>
            <button
              type="button"
              onClick={() =>
                onDispatch({
                  type: 'RESOLVE_TELESCOPE',
                  playerId: viewer.id,
                  decision: 'DISCARD',
                })
              }
              className="min-h-12 rounded-xl bg-rose-500 px-3 py-3 text-sm font-bold text-white"
            >
              심해로 버리기
            </button>
          </div>
        </section>
      );
    }
  }

  // 9. 광신도 의식 (광신도 우두머리 전용)
  if (state.phase === 'CULT_RITUAL' && state.activeCultRitual) {
    const ritual = state.activeCultRitual;
    const isLeader = viewer.faction === 'CULT_LEADER';

    if (!isLeader) {
      return (
        <section className="rounded-2xl border border-amber-400/30 bg-[#121B29] p-4">
          <div className="flex items-center gap-2 text-amber-300">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            <h2 className="text-sm font-bold">광신도 의식 진행 중</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            공개된 의식: {CULT_RITUAL_LABELS[ritual]} — 의식이 끝날 때까지 잠시 기다려 주세요.
          </p>
        </section>
      );
    }

    if (ritual === 'CONVERSION') {
      const eligible = getConvertibleTargets(state);
      const eligibleIds = new Set(eligible.map((p) => p.id));

      return (
        <PrivacyShield
          mode="toggle"
          label="의식 진행 (비밀)"
          hint={CULT_RITUAL_DESCRIPTIONS[ritual]}
        >
          <div className="space-y-2">
            {eligible.length === 0 ? (
              <button
                type="button"
                onClick={() =>
                  onDispatch({
                    type: 'RESOLVE_CULT_CONVERSION',
                    playerId: viewer.id,
                    targetPlayerId: null,
                  })
                }
                className="min-h-11 w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950"
              >
                개종 가능한 대상 없음 — 의식 종료
              </button>
            ) : (
              state.players
                .filter((p) => p.id !== viewer.id)
                .map((p) => {
                  const canConvert = eligibleIds.has(p.id);
                  const lockReason = !p.isAlive
                    ? '탈락'
                    : p.isUnconvertible
                      ? '수색·채찍질 이력 (개종 불가)'
                      : null;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!canConvert}
                      onClick={() =>
                        onDispatch({
                          type: 'RESOLVE_CULT_CONVERSION',
                          playerId: viewer.id,
                          targetPlayerId: p.id,
                        })
                      }
                      className="flex min-h-11 w-full items-center justify-between rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-left text-sm font-semibold text-amber-200 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:border-white/5 disabled:bg-white/5 disabled:text-slate-500"
                    >
                      <span>{p.name}</span>
                      <span className="text-xs font-normal">
                        {lockReason ?? '개종시키기'}
                      </span>
                    </button>
                  );
                })
            )}
          </div>
        </PrivacyShield>
      );
    }

    if (ritual === 'GUN_STASH') {
      const alivePlayers = state.players.filter((p) => p.isAlive);
      const totalAssigned = Object.values(stashDist).reduce((a, b) => a + b, 0);
      const remaining = 3 - totalAssigned;

      return (
        <PrivacyShield
          mode="toggle"
          label="의식 진행 (비밀)"
          hint={`총 3정을 원하는 생존자들에게 분배하세요 (남은 수량: ${remaining}정)`}
        >
          <div className="space-y-2">
            {alivePlayers.map((p) => {
              const assigned = stashDist[p.id] ?? 0;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#121B29] px-3 py-2"
                >
                  <span className="text-sm font-medium text-slate-100">
                    {p.name}{' '}
                    <span className="text-xs text-slate-400">(현재 {p.guns}정)</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={assigned <= 0}
                      onClick={() =>
                        setStashDist((prev) => ({
                          ...prev,
                          [p.id]: Math.max(0, assigned - 1),
                        }))
                      }
                      className="h-9 w-9 rounded-lg border border-white/15 bg-white/5 text-sm font-bold disabled:opacity-30"
                      aria-label={`${p.name} 총 빼기`}
                    >
                      -
                    </button>
                    <span className="w-6 text-center text-sm font-bold tabular-nums text-amber-300">
                      +{assigned}
                    </span>
                    <button
                      type="button"
                      disabled={remaining <= 0}
                      onClick={() =>
                        setStashDist((prev) => ({ ...prev, [p.id]: assigned + 1 }))
                      }
                      className="h-9 w-9 rounded-lg border border-amber-400/40 bg-amber-500/15 text-sm font-bold text-amber-300 disabled:opacity-30"
                      aria-label={`${p.name} 총 추가`}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              disabled={totalAssigned !== 3}
              onClick={() =>
                onDispatch({
                  type: 'RESOLVE_CULT_GUN_STASH',
                  playerId: viewer.id,
                  distribution: stashDist,
                })
              }
              className="mt-2 min-h-11 w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-40"
            >
              총 3정 분배 완료
            </button>
          </div>
        </PrivacyShield>
      );
    }

    if (ritual === 'CULT_CABIN_SEARCH') {
      const teamIds = [state.captainId, state.lieutenantId, state.navigatorId].filter(
        Boolean
      ) as string[];
      const teamPlayers = teamIds
        .map((id) => state.players.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));

      return (
        <section className="space-y-3">
          <PrivacyShield
            label="의식 진행 (비밀)"
            hint="이번 항해 팀(선장·부선장·항해사)의 현재 세력을 확인하세요"
          >
            <ul className="space-y-2">
              {teamPlayers.map((tp) => (
                <li
                  key={tp.id}
                  className="flex items-center justify-between rounded-lg border border-white/10 bg-[#121B29] px-3 py-2 text-sm"
                >
                  <span className="font-medium text-slate-100">{tp.name}</span>
                  <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    {FACTION_LABELS[tp.faction]}
                  </span>
                </li>
              ))}
            </ul>
          </PrivacyShield>
          <button
            type="button"
            onClick={() =>
              onDispatch({
                type: 'CONFIRM_CULT_CABIN_SEARCH',
                playerId: viewer.id,
              })
            }
            className="min-h-12 w-full rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-slate-950"
          >
            열람 완료
          </button>
        </section>
      );
    }
  }

  return null;
};
