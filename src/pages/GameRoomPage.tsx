import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  ExternalLink,
  Home,
  LogOut,
  Play,
  Radio,
  ScrollText,
  Users,
} from 'lucide-react';
import { GameAction, GameState } from '../engine/types';
import { FACTION_LABELS, PHASE_LABELS } from '../engine/labels';
import { PLAYER_COUNT_CONFIGS } from '../engine/setup';
import { getOrCreatePlayerId, isAdminAuthenticated } from '../services/adminAuth';
import { dispatchRoomAction, subscribeRoom } from '../services/roomStore';
import { SeaMapSvg } from '../components/SeaMapSvg';
import { CrewStrip } from '../components/CrewStrip';
import { ActionPanel } from '../components/ActionPanel';
import { PrivacyShield } from '../components/PrivacyShield';
import { NativeDialog } from '../components/NativeDialog';

interface GameRoomPageProps {
  roomCode: string;
  onExitHome: () => void;
}

/**
 * 모바일 세로(Portrait) 전용 플레이어 화면 (#/play/6자리코드)
 * - 공용 화면 없이 스마트폰 세로 화면만으로 전체 항해를 쾌적하게 진행합니다.
 * - 개종 여부, 원래 세력(주머니), 해적 동료 등 모든 비밀 정보는 PrivacyShield 안에서만 열람하며,
 *   개종 시 광신도 우두머리(교주)가 누구인지는 절대 표시하지 않습니다.
 */
export const GameRoomPage: React.FC<GameRoomPageProps> = ({
  roomCode,
  onExitHome,
}) => {
  const playerId = getOrCreatePlayerId();
  const isAdmin = isAdminAuthenticated();

  const [state, setState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState<'ROLE' | 'LOG' | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // 모든 플레이어에게 공평하게 표시되는 "개종 의식 이후 내 세력 확인" 중립 리마인더 카운터
  const [checkedConversionCount, setCheckedConversionCount] = useState(0);

  useEffect(() => {
    setLoading(true);
    const unsubscribe = subscribeRoom(roomCode, (next) => {
      setState(next);
      setLoading(false);
    });
    return unsubscribe;
  }, [roomCode]);

  const handleDispatch = async (action: GameAction) => {
    const result = await dispatchRoomAction(roomCode, action);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    setErrorMessage(null);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
        <Radio className="mb-3 h-7 w-7 animate-pulse text-sky-400" aria-hidden="true" />
        <p className="text-sm text-slate-300">방 [{roomCode}]에 연결 중...</p>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
        <h1 className="text-base font-bold text-slate-100">방을 찾을 수 없습니다</h1>
        <p className="mt-1.5 text-xs text-slate-400">6자리 방 코드를 다시 확인해 주세요.</p>
        <button
          type="button"
          onClick={onExitHome}
          className="mt-4 min-h-11 rounded-xl border border-white/15 bg-white/5 px-5 text-xs font-semibold text-slate-200"
        >
          홈으로 돌아가기
        </button>
      </div>
    );
  }

  const viewer = state.players.find((p) => p.id === playerId) ?? null;

  // 대기실(LOBBY) 화면
  if (state.phase === 'LOBBY') {
    const canStart = state.players.length >= 5 && state.players.length <= 11;
    const cfg = PLAYER_COUNT_CONFIGS[state.players.length];

    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-5">
        <header className="mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={async () => {
              if (viewer) {
                await handleDispatch({ type: 'LEAVE_LOBBY', playerId });
              }
              onExitHome();
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#121B29] px-3 text-xs font-semibold text-slate-300 hover:bg-white/10"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            나가기
          </button>

          <a
            href={`#/board/${state.roomCode}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/12 px-3 text-xs font-semibold text-amber-300"
          >
            공용 보드
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </header>

        <main className="flex-1 space-y-4">
          <section className="rounded-2xl border border-white/10 bg-[#121B29] p-5 text-center">
            <p className="text-xs font-semibold text-slate-400">방 코드 (숫자 6자리)</p>
            <div className="mt-1.5 flex items-center justify-center gap-2">
              <h1 className="text-3xl font-extrabold tracking-[0.22em] tabular-nums text-amber-300">
                {state.roomCode}
              </h1>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                aria-label="방 코드 복사"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-slate-200 hover:bg-white/10"
              >
                {copiedCode ? (
                  <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              {state.mapType === 'QUICK' ? '짧은 여정 (19장)' : '긴 여정 (23장 · 보급로)'}
            </p>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#121B29] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-100">
                <Users className="h-4 w-4 text-sky-400" aria-hidden="true" />
                대기 중인 선원 ({state.players.length} / 5~11명)
              </h2>
            </div>

            <ul className="grid grid-cols-2 gap-2">
              {state.players.map((p) => (
                <li
                  key={p.id}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                    p.id === playerId
                      ? 'border-sky-400/40 bg-sky-500/12 text-sky-200'
                      : 'border-white/8 bg-[#0B111A] text-slate-200'
                  }`}
                >
                  {p.name} {p.id === playerId ? '(나)' : ''}
                </li>
              ))}
            </ul>

            {cfg && (
              <p className="mt-3 border-t border-white/8 pt-2.5 text-[11px] text-slate-400">
                반란 기준 <strong className="text-slate-200">{cfg.mutinyThreshold}정</strong> · 비번
                팻말 <strong className="text-slate-200">{cfg.offDutySigns}개</strong>
              </p>
            )}
          </section>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {errorMessage}
            </div>
          )}

          {isAdmin ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={() =>
                void handleDispatch({ type: 'START_GAME', mapType: state.mapType })
              }
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              {canStart
                ? `항해 시작 (${state.players.length}명)`
                : `5명 이상 접속 시 시작 가능 (현재 ${state.players.length}명)`}
            </button>
          ) : (
            <div className="rounded-xl border border-white/8 bg-[#121B29] p-4 text-center text-xs text-slate-400">
              모든 선원이 입장하면 방장(어드민)이 항해를 시작합니다.
            </div>
          )}
        </main>
      </div>
    );
  }

  // 진행 중인데 현재 세션이 참가자 목록에 없는 경우
  if (!viewer) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
        <h1 className="text-base font-bold text-slate-100">이미 시작된 항해입니다</h1>
        <p className="mt-1.5 text-xs text-slate-400">
          관전하시려면 공용 보드 화면을 이용해 주세요.
        </p>
        <div className="mt-4 flex gap-2">
          <a
            href={`#/board/${state.roomCode}`}
            className="inline-flex min-h-11 items-center rounded-xl bg-amber-400 px-4 text-xs font-bold text-slate-950"
          >
            공용 보드 보기
          </a>
          <button
            type="button"
            onClick={onExitHome}
            className="min-h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-semibold text-slate-200"
          >
            홈으로
          </button>
        </div>
      </div>
    );
  }

  const myNotices = state.privateNotices.filter((n) => n.viewerId === viewer.id);
  const latestLog = state.logs[state.logs.length - 1];
  const hasUncheckedRitual = state.cultConversionCount > checkedConversionCount;

  // 초기 해적 동료 (해적 비밀 모임에서 확인한 동료 — 쉴드 내부에서만 표시)
  const pirateAllies =
    viewer.initialFaction === 'PIRATE'
      ? state.players.filter((p) => p.initialFaction === 'PIRATE' && p.id !== viewer.id)
      : [];

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-3.5 pb-8 pt-3">
      {/* 상단 고정 미니멀 헤더 (모바일 세로 최적화) */}
      <header className="sticky top-0 z-20 mb-2.5 rounded-2xl border border-white/10 bg-[#0E1623]/95 px-3 py-2.5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onExitHome}
              aria-label="홈으로"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold tracking-widest tabular-nums text-amber-300">
                  {state.roomCode}
                </span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-200">
                  R{state.round}
                </span>
                <span className="whitespace-nowrap rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                  {PHASE_LABELS[state.phase]}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                {viewer.name}
              </p>
            </div>
          </div>

          <nav aria-label="게임 도구" className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setCheckedConversionCount(state.cultConversionCount);
                setOpenModal('ROLE');
              }}
              aria-label="내 세력 비밀 확인"
              className="relative inline-flex h-9 items-center gap-1 rounded-xl border border-white/12 bg-white/5 px-2.5 text-xs font-semibold text-slate-100 hover:bg-white/10"
            >
              <Eye className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              세력
              {hasUncheckedRitual && (
                <span
                  aria-label="의식 후 확인 필요"
                  className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-400"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => setOpenModal('LOG')}
              aria-label="항해 일지"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
            >
              <ScrollText className="h-4 w-4" aria-hidden="true" />
            </button>
            <a
              href={`#/board/${state.roomCode}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="공용 보드 새 창 열기"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </nav>
        </div>
      </header>

      <main className="flex-1 space-y-3">
        {/* 최신 공개 알림 */}
        {latestLog && (
          <div
            aria-live="polite"
            className="rounded-xl border border-white/8 bg-[#121B29] px-3 py-2 text-xs leading-relaxed text-slate-200"
          >
            {latestLog.message}
          </div>
        )}

        {/* 규칙 차단 오류 */}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200"
          >
            {errorMessage}
          </div>
        )}

        {/* 1. 실물 1:1 육각 해역 보드 */}
        <SeaMapSvg state={state} />

        {/* 2. 공개 선원 현황 */}
        <CrewStrip state={state} viewerId={viewer.id} />

        {/* 개인 비밀 전령 (선실 수색 등 — 쉴드 밖 라벨은 항상 중립 텍스트!) */}
        {myNotices.map((notice) => (
          <div key={notice.id} className="space-y-2">
            <PrivacyShield
              label="비밀 전령 도착"
              hint="주변에 보이지 않도록 길게 눌러 확인하세요"
            >
              <p className="text-sm font-bold text-slate-100">{notice.innerTitle}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {notice.description}
              </p>
              {notice.inspectedPlayers && (
                <ul className="mt-2 space-y-1">
                  {notice.inspectedPlayers.map((ip) => (
                    <li
                      key={ip.playerId}
                      className="flex items-center justify-between rounded-lg bg-[#121B29] px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-slate-200">{ip.playerName}</span>
                      <span className="text-right">
                        <strong className="text-amber-300">
                          {FACTION_LABELS[ip.faction]}
                        </strong>
                        {ip.initialFaction && ip.initialFaction !== ip.faction && (
                          <span className="ml-1.5 text-[11px] text-slate-400">
                            (원래 주머니: {FACTION_LABELS[ip.initialFaction]} · 촉수 신호)
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </PrivacyShield>
            <button
              type="button"
              onClick={() =>
                void handleDispatch({
                  type: 'DISMISS_PRIVATE_NOTICE',
                  playerId: viewer.id,
                  noticeId: notice.id,
                })
              }
              className="min-h-10 w-full rounded-xl border border-white/12 bg-white/5 text-xs font-semibold text-slate-300 hover:bg-white/10"
            >
              확인 후 닫기
            </button>
          </div>
        ))}

        {/* 3. 단계별 단일 행동 컨트롤러 */}
        <ActionPanel
          state={state}
          viewerId={viewer.id}
          onDispatch={(a) => void handleDispatch(a)}
          onExitHome={onExitHome}
        />
      </main>

      {/* 모달 1: 내 세력 비밀 확인 (개종 전 원래 세력 표시 + 교주 비노출!) */}
      <NativeDialog
        open={openModal === 'ROLE'}
        title="비밀 세력 확인"
        onClose={() => setOpenModal(null)}
      >
        <PrivacyShield label="내 세력 정보" hint="길게 누르는 동안에만 표시됩니다">
          <div className="space-y-2.5">
            <div>
              <p className="text-xs text-slate-400">현재 세력</p>
              <p
                className={`mt-0.5 text-xl font-extrabold ${
                  viewer.faction === 'SAILOR'
                    ? 'text-sky-400'
                    : viewer.faction === 'PIRATE'
                      ? 'text-rose-400'
                      : 'text-amber-400'
                }`}
              >
                {FACTION_LABELS[viewer.faction]}
              </p>
            </div>

            {/* 개종되었을 때: 원래 주머니(개종 전 세력) 명확 표시, 교주는 절대 비공개! */}
            {viewer.faction !== viewer.initialFaction && (
              <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                <p className="font-semibold">광신도로 개종되었습니다.</p>
                <p className="mt-1 text-slate-300">
                  개종 전 원래 세력(주머니):{' '}
                  <strong className="text-slate-100">
                    {FACTION_LABELS[viewer.initialFaction]}
                  </strong>
                </p>
              </div>
            )}

            {/* 초기 해적 동료 (해적 비밀 모임 정보) */}
            {viewer.initialFaction === 'PIRATE' && (
              <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                {pirateAllies.length > 0 ? (
                  <>
                    초기 해적 동료:{' '}
                    <strong>{pirateAllies.map((a) => a.name).join(', ')}</strong>
                  </>
                ) : (
                  '단독 해적으로 시작했습니다.'
                )}
              </div>
            )}
          </div>
        </PrivacyShield>
      </NativeDialog>

      {/* 모달 2: 공개 항해 일지 + 최근 반란 결과 */}
      <NativeDialog
        open={openModal === 'LOG'}
        title="공개 항해 일지"
        onClose={() => setOpenModal(null)}
      >
        <div className="space-y-4">
          {state.lastMutinyResult && (
            <div className="rounded-xl border border-white/10 bg-[#0B111A] p-3">
              <p className="text-xs font-bold text-slate-200">
                최근 반란 투표 (R{state.lastMutinyResult.round}) —{' '}
                {state.lastMutinyResult.succeeded ? '성공' : '부결'} (
                {state.lastMutinyResult.totalGuns}/{state.lastMutinyResult.threshold}정)
              </p>
              <ul className="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-300">
                {state.lastMutinyResult.votes.map((v) => (
                  <li key={v.playerId} className="flex justify-between rounded bg-white/5 px-2 py-1">
                    <span>
                      {v.playerName}
                      {v.isMuted ? '(침묵)' : ''}
                    </span>
                    <strong className="tabular-nums">{v.guns}정</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ol className="space-y-2 text-xs">
            {[...state.logs].reverse().map((l) => (
              <li
                key={l.id}
                className="rounded-xl border border-white/8 bg-[#0B111A] px-3 py-2 leading-relaxed text-slate-300"
              >
                <span className="mr-1.5 font-bold text-sky-400">R{l.round}</span>
                {l.message}
              </li>
            ))}
          </ol>
        </div>
      </NativeDialog>
    </div>
  );
};
