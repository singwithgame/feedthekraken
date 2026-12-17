import React, { useEffect, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  Compass,
  Crosshair,
  Radio,
  RotateCw,
  ScrollText,
  Trophy,
  Users,
} from 'lucide-react';
import { GameState } from '../engine/types';
import { PHASE_LABELS, WINNER_LABELS } from '../engine/labels';
import { subscribeRoom } from '../services/roomStore';
import { SeaMapSvg } from '../components/SeaMapSvg';
import { CrewStrip } from '../components/CrewStrip';

interface TableBoardPageProps {
  roomCode: string;
  onExitHome: () => void;
}

/**
 * 다 같이 보며 논의하는 공용 테이블 보드 화면 (#/board/6자리코드)
 * - 16:9 가로(Landscape) 비율 컨테이너를 유지하여 TV·태블릿·모니터에서 한 화면에 모든 공개 정보가 들어옵니다.
 * - 개인 비밀 정보(세력, 뽑은 카드, 수색 결과, 개종 여부)는 절대 표시하지 않습니다.
 */
export const TableBoardPage: React.FC<TableBoardPageProps> = ({ roomCode, onExitHome }) => {
  const [state, setState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const unsubscribe = subscribeRoom(roomCode, (next) => {
      setState(next);
      setLoading(false);
    });
    return unsubscribe;
  }, [roomCode]);

  if (loading || !state) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
        <Radio className="mb-3 h-8 w-8 animate-pulse text-sky-400" aria-hidden="true" />
        <h1 className="text-lg font-bold text-slate-100">
          {loading ? `방 [${roomCode}] 연결 중...` : `방 [${roomCode}]을 찾을 수 없습니다`}
        </h1>
        <button
          type="button"
          onClick={onExitHome}
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-semibold text-slate-200 hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          홈으로
        </button>
      </div>
    );
  }

  const captain = state.players.find((p) => p.id === state.captainId);
  const lt = state.players.find((p) => p.id === state.lieutenantId);
  const nav = state.players.find((p) => p.id === state.navigatorId);

  return (
    <div className="flex min-h-dvh w-full flex-col items-center justify-center bg-[#080D14] p-2 sm:p-4">
      {/* 세로 화면으로 열었을 때 가로 회전 권장 안내 */}
      <div className="mb-2 flex w-full max-w-[1440px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200 landscape:hidden">
        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
        공용 보드는 가로(Landscape) 화면 비율로 최적화되어 있습니다.
      </div>

      {/* 16:9 가로(Landscape) 고정 공용 보드 프레임 — 어떤 해상도에서도 스크롤 없이 16:9 딱 맞춤 */}
      <div
        style={{ width: 'min(100%, 1440px, calc((100dvh - 2rem) * 16 / 9))' }}
        className="flex aspect-video flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B111A] p-3 shadow-2xl sm:p-4"
      >
        {/* 상단 컴팩트 상태 바 */}
        <header className="mb-3 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#121B29] px-4 py-2.5">
          <div className="flex items-center gap-3">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <Anchor className="h-4 w-4" aria-hidden="true" />
            </div>
            <h1 className="text-sm font-extrabold text-slate-100 sm:text-base">
              피드 더 크라켄
            </h1>
            <span className="rounded-md border border-white/12 bg-[#0B111A] px-2.5 py-0.5 text-xs font-extrabold tracking-[0.2em] tabular-nums text-amber-300">
              {state.roomCode}
            </span>
            <span className="hidden text-xs text-slate-400 md:inline">
              {state.mapType === 'QUICK' ? '짧은 여정' : '긴 여정'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {state.phase !== 'LOBBY' && (
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold tabular-nums text-slate-200">
                R{state.round}
              </span>
            )}
            <span className="rounded-full bg-sky-500/20 px-3 py-1 text-xs font-bold text-sky-300">
              {PHASE_LABELS[state.phase]}
            </span>
            <button
              type="button"
              onClick={onExitHome}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              홈
            </button>
          </div>
        </header>

        {/* 대기실(LOBBY) 가로 보드 화면 */}
        {state.phase === 'LOBBY' ? (
          <main className="grid min-h-0 flex-1 grid-cols-12 gap-4">
            <div className="col-span-5 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#121B29] p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                입장 코드 (숫자 6자리)
              </p>
              <p className="mt-3 text-5xl font-black tracking-[0.2em] tabular-nums text-amber-300 lg:text-6xl">
                {state.roomCode.slice(0, 3)} {state.roomCode.slice(3)}
              </p>
              <p className="mt-4 text-xs text-slate-400">
                각자 스마트폰에서 위 6자리 숫자를 입력해 입장하세요
              </p>
            </div>

            <div className="col-span-7 flex flex-col rounded-2xl border border-white/10 bg-[#121B29] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-100">
                  <Users className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  접속한 선원 ({state.players.length} / 5~11명)
                </h2>
              </div>
              {state.players.length === 0 ? (
                <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
                  선원들의 입장을 기다리는 중...
                </div>
              ) : (
                <ul className="grid grid-cols-3 gap-2.5">
                  {state.players.map((p, idx) => (
                    <li
                      key={p.id}
                      className="rounded-xl border border-white/10 bg-[#0B111A] px-3.5 py-3 text-sm font-bold text-slate-100"
                    >
                      <span className="mr-1.5 text-xs tabular-nums text-slate-500">
                        {idx + 1}.
                      </span>
                      {p.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </main>
        ) : (
          /* 게임 진행 / 종료 가로 16:9 2단 메인 화면 */
          <main className="grid min-h-0 flex-1 grid-cols-12 gap-3">
            {/* 좌측 7칸: 1:1 육각 해역 지도 + 지도부 바 */}
            <div className="col-span-7 flex min-h-0 flex-col gap-2.5">
              {state.phase === 'GAME_OVER' && state.winner && (
                <div
                  role="status"
                  className="flex shrink-0 items-center gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5"
                >
                  <Trophy className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
                  <p className="truncate text-sm font-extrabold text-amber-200">
                    {WINNER_LABELS[state.winner]} —{' '}
                    <span className="font-medium text-slate-200">{state.winReason}</span>
                  </p>
                </div>
              )}

              <div className="min-h-0 flex-1">
                <SeaMapSvg state={state} large />
              </div>

              {/* 하단 항해 지도부 & 반란 기준 */}
              <section
                aria-label="현재 항해 지도부"
                className="grid shrink-0 grid-cols-4 gap-2"
              >
                <div className="rounded-xl border border-amber-400/30 bg-[#121B29] px-3 py-2">
                  <p className="text-[10px] text-amber-300/80">선장</p>
                  <p className="truncate text-xs font-bold text-amber-200 sm:text-sm">
                    {captain?.name ?? '-'}
                  </p>
                </div>
                <div className="rounded-xl border border-sky-400/25 bg-[#121B29] px-3 py-2">
                  <p className="text-[10px] text-sky-300/80">부선장</p>
                  <p className="truncate text-xs font-bold text-sky-200 sm:text-sm">
                    {lt?.name ?? '미정'}
                  </p>
                </div>
                <div className="rounded-xl border border-cyan-400/25 bg-[#121B29] px-3 py-2">
                  <p className="flex items-center gap-1 text-[10px] text-cyan-300/80">
                    <Compass className="h-3 w-3" aria-hidden="true" />
                    항해사
                  </p>
                  <p className="truncate text-xs font-bold text-cyan-200 sm:text-sm">
                    {nav?.name ?? '미정'}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-500/25 bg-[#121B29] px-3 py-2">
                  <p className="flex items-center gap-1 text-[10px] text-rose-300/80">
                    <Crosshair className="h-3 w-3" aria-hidden="true" />
                    반란 기준
                  </p>
                  <p className="text-xs font-bold tabular-nums text-rose-200 sm:text-sm">
                    {state.mutinyThreshold}정 이상
                  </p>
                </div>
              </section>
            </div>

            {/* 우측 5칸: 선원 현황 + 최근 반란 + 실시간 일지 */}
            <div className="col-span-5 flex min-h-0 flex-col gap-2.5">
              {/* 공개 선원 현황 */}
              <div className="shrink-0 rounded-xl border border-white/10 bg-[#0E1623] p-2.5">
                <CrewStrip state={state} viewerId={null} boardMode />
              </div>

              {/* 최근 반란 투표 요약 */}
              {state.lastMutinyResult && (
                <section
                  aria-label="최근 반란 투표 결과"
                  className="shrink-0 rounded-xl border border-white/10 bg-[#121B29] px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-bold text-slate-200">
                      최근 반란 (R{state.lastMutinyResult.round})
                    </h2>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                        state.lastMutinyResult.succeeded
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {state.lastMutinyResult.succeeded ? '성공' : '부결'} (
                      {state.lastMutinyResult.totalGuns}/{state.lastMutinyResult.threshold}정)
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1 text-[11px]">
                    {state.lastMutinyResult.votes.map((v) => (
                      <span
                        key={v.playerId}
                        className="rounded bg-[#0B111A] px-2 py-0.5 text-slate-300"
                      >
                        {v.playerName}:{' '}
                        <strong
                          className={`tabular-nums ${
                            v.guns > 0 ? 'text-rose-400' : 'text-slate-500'
                          }`}
                        >
                          {v.guns}
                        </strong>
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* 실시간 공개 항해 일지 */}
              <section
                aria-label="실시간 항해 일지"
                className="flex min-h-0 flex-1 flex-col rounded-xl border border-white/10 bg-[#121B29] p-3"
              >
                <div className="mb-2 flex shrink-0 items-center gap-1.5">
                  <ScrollText className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <h2 className="text-xs font-bold text-slate-200">실시간 항해 일지</h2>
                </div>
                <ol className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                  {[...state.logs].reverse().map((entry) => {
                    const badgeColor =
                      entry.tone === 'sailor'
                        ? 'border-sky-400/30 bg-sky-500/8 text-sky-200'
                        : entry.tone === 'pirate'
                          ? 'border-rose-500/30 bg-rose-500/8 text-rose-200'
                          : entry.tone === 'cult'
                            ? 'border-amber-400/30 bg-amber-500/8 text-amber-200'
                            : entry.tone === 'danger'
                              ? 'border-rose-400/40 bg-rose-500/12 text-rose-100'
                              : 'border-white/8 bg-[#0B111A] text-slate-300';

                    return (
                      <li
                        key={entry.id}
                        className={`rounded-lg border px-2.5 py-1.5 leading-snug ${badgeColor}`}
                      >
                        <span className="mr-1.5 font-bold tabular-nums opacity-70">
                          R{entry.round}
                        </span>
                        {entry.message}
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>
          </main>
        )}
      </div>
    </div>
  );
};
