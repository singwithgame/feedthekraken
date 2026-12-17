import React, { useEffect, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Copy,
  ExternalLink,
  History,
  Lock,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { GameHistoryRecord, GameState, MapType } from '../engine/types';
import { FACTION_LABELS, PHASE_LABELS, WINNER_LABELS } from '../engine/labels';
import { createLobbyRoomState, PLAYER_COUNT_CONFIGS } from '../engine/setup';
import { getSeaMap } from '../engine/maps';
import { SeaMapSvg } from '../components/SeaMapSvg';
import {
  getOrCreatePlayerId,
  isAdminAuthenticated,
  logoutAdmin,
  verifyAdminPassword,
} from '../services/adminAuth';
import {
  createRoom,
  deleteGameHistory,
  dispatchRoomAction,
  isFirebaseConfigured,
  listActiveRooms,
  listGameHistory,
  subscribeRoom,
} from '../services/roomStore';

interface AdminPageProps {
  onExitHome: () => void;
  onJoinAsPlayer: (roomCode: string) => void;
}

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildReplayMapState(rec: GameHistoryRecord): GameState {
  const base = createLobbyRoomState({ roomCode: rec.roomCode, mapType: rec.mapType });
  const seaMap = getSeaMap(rec.mapType);
  const path = rec.shipPath && rec.shipPath.length > 0 ? rec.shipPath : [seaMap.startNodeId];
  return {
    ...base,
    phase: 'GAME_OVER',
    round: rec.rounds,
    shipPath: path,
    shipNodeId: path[path.length - 1],
    usedMapActionNodes: rec.usedMapActionNodes ?? [],
    winner: rec.winner,
    winReason: rec.winReason,
  };
}

/**
 * 어드민 콘솔 (#/admin)
 * - 비밀번호 인증을 통과한 관리자만 6자리 숫자 방 생성, 게임 시작, 과거 기록 조회 가능
 */
export const AdminPage: React.FC<AdminPageProps> = ({
  onExitHome,
  onJoinAsPlayer,
}) => {
  const [authed, setAuthed] = useState<boolean>(() => isAdminAuthenticated());
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<'ROOMS' | 'HISTORY'>('ROOMS');
  const [mapType, setMapType] = useState<MapType>('QUICK');
  const [rooms, setRooms] = useState<GameState[]>([]);
  const [selectedRoomCode, setSelectedRoomCode] = useState<string | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<GameState | null>(null);
  const [history, setHistory] = useState<GameHistoryRecord[]>([]);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [adminNickname, setAdminNickname] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshData = async () => {
    const [activeList, historyList] = await Promise.all([
      listActiveRooms(),
      listGameHistory(),
    ]);
    setRooms(activeList);
    setHistory(historyList);
  };

  useEffect(() => {
    if (!authed) return;
    void refreshData();
  }, [authed, tab]);

  // 선택된 방 실시간 구독 (대기실 입장 현황 실시간 확인)
  useEffect(() => {
    if (!authed || !selectedRoomCode) {
      setSelectedRoom(null);
      return;
    }
    return subscribeRoom(selectedRoomCode, (next) => {
      setSelectedRoom(next);
    });
  }, [authed, selectedRoomCode]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyAdminPassword(password)) {
      setAuthed(true);
      setAuthError(null);
      setPassword('');
    } else {
      setAuthError('비밀번호가 일치하지 않습니다.');
    }
  };

  const handleCreateRoom = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const created = await createRoom(mapType);
      setSelectedRoomCode(created.roomCode);
      setSelectedRoom(created);
      await refreshData();
    } finally {
      setBusy(false);
    }
  };

  const handleStartRoom = async (room: GameState) => {
    setBusy(true);
    setActionError(null);
    try {
      const res = await dispatchRoomAction(room.roomCode, {
        type: 'START_GAME',
        mapType: room.mapType,
      });
      if (!res.ok) {
        setActionError(res.error);
      } else {
        await refreshData();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAdminJoinPlayer = async (room: GameState) => {
    const name = adminNickname.trim();
    if (!name) {
      setActionError('참여할 닉네임을 입력해 주세요.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const res = await dispatchRoomAction(room.roomCode, {
        type: 'JOIN_LOBBY',
        playerId: getOrCreatePlayerId(),
        name,
      });
      if (!res.ok) {
        setActionError(res.error);
        return;
      }
      onJoinAsPlayer(room.roomCode);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  // 미인증 시 비밀번호 입력 화면
  if (!authed) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-8">
        <div className="mb-5 flex items-center justify-between">
          <button
            type="button"
            onClick={onExitHome}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#121B29] px-3 text-xs font-semibold text-slate-300 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            홈
          </button>
        </div>

        <form
          onSubmit={handleLogin}
          className="space-y-4 rounded-2xl border border-white/10 bg-[#121B29] p-5"
        >
          <div className="flex items-center gap-2.5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-100">어드민 인증</h1>
              <p className="text-xs text-slate-400">방 생성 및 과거 기록 관리</p>
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="mb-1.5 block text-xs font-semibold text-slate-400"
            >
              비밀번호
            </label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="어드민 비밀번호 입력"
              required
              autoFocus
              className="min-h-11 w-full rounded-xl border border-white/12 bg-[#0B111A] px-3.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {authError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs text-rose-200"
            >
              {authError}
            </p>
          )}

          <button
            type="submit"
            className="min-h-11 w-full rounded-xl bg-amber-400 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-300"
          >
            확인
          </button>
        </form>
      </div>
    );
  }

  const cloudEnabled = isFirebaseConfigured();

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 py-5">
      {/* 상단 바 */}
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#121B29] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Anchor className="h-5 w-5 text-amber-400" aria-hidden="true" />
          <h1 className="text-base font-extrabold text-slate-100">어드민 콘솔</h1>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              cloudEnabled
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-slate-700/70 text-slate-300'
            }`}
          >
            <Cloud className="h-3 w-3" aria-hidden="true" />
            {cloudEnabled ? 'Firebase 실시간' : '로컬 동기화'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onExitHome}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-semibold text-slate-300 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            홈
          </button>
          <button
            type="button"
            onClick={() => {
              logoutAdmin();
              setAuthed(false);
            }}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-semibold text-slate-300 hover:bg-white/10"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            잠금
          </button>
        </div>
      </header>

      {/* 탭 전환 */}
      <nav aria-label="어드민 메뉴" className="mb-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab('ROOMS')}
          aria-pressed={tab === 'ROOMS'}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border text-xs font-bold transition-colors ${
            tab === 'ROOMS'
              ? 'border-amber-400 bg-amber-500/15 text-amber-300'
              : 'border-white/10 bg-[#121B29] text-slate-400 hover:text-slate-200'
          }`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          방 생성 · 대기실 관리
        </button>
        <button
          type="button"
          onClick={() => setTab('HISTORY')}
          aria-pressed={tab === 'HISTORY'}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border text-xs font-bold transition-colors ${
            tab === 'HISTORY'
              ? 'border-sky-400 bg-sky-500/15 text-sky-300'
              : 'border-white/10 bg-[#121B29] text-slate-400 hover:text-slate-200'
          }`}
        >
          <History className="h-4 w-4" aria-hidden="true" />
          과거 기록 ({history.length})
        </button>
      </nav>

      <main className="space-y-4">
        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {actionError}
          </div>
        )}

        {tab === 'ROOMS' ? (
          <>
            {/* 새 방 개설 카드 */}
            <section className="space-y-3 rounded-2xl border border-white/10 bg-[#121B29] p-4">
              <h2 className="text-sm font-bold text-slate-100">새 방 생성 (숫자 6자리)</h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMapType('QUICK')}
                  aria-pressed={mapType === 'QUICK'}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    mapType === 'QUICK'
                      ? 'border-sky-400 bg-sky-500/12 text-slate-100'
                      : 'border-white/10 bg-[#0B111A] text-slate-400'
                  }`}
                >
                  <p className="text-xs font-bold">짧은 여정</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">5~7인 추천 · 19장</p>
                </button>
                <button
                  type="button"
                  onClick={() => setMapType('LONG')}
                  aria-pressed={mapType === 'LONG'}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    mapType === 'LONG'
                      ? 'border-sky-400 bg-sky-500/12 text-slate-100'
                      : 'border-white/10 bg-[#0B111A] text-slate-400'
                  }`}
                >
                  <p className="text-xs font-bold">긴 여정</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">7~11인 추천 · 23장 · 보급로</p>
                </button>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateRoom()}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-300 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                새 방 개설하기
              </button>
            </section>

            {/* 현재 선택된 방 실시간 제어판 */}
            {selectedRoom && (
              <section className="space-y-3 rounded-2xl border border-amber-400/35 bg-[#121B29] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-slate-400">입장 코드 (숫자 6자리)</p>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className="text-2xl font-extrabold tracking-[0.22em] tabular-nums text-amber-300">
                        {selectedRoom.roomCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode(selectedRoom.roomCode)}
                        aria-label="방 코드 복사"
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2 text-[11px] text-slate-200 hover:bg-white/10"
                      >
                        {copiedCode === selectedRoom.roomCode ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                            복사됨
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            복사
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <a
                    href={`#/board/${selectedRoom.roomCode}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/12 px-3 text-xs font-bold text-sky-300 hover:bg-sky-500/20"
                  >
                    공용 보드 열기 (16:9)
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>

                {/* 접속 선원 목록 */}
                <div className="rounded-xl border border-white/8 bg-[#0B111A] p-3">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
                      <Users className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                      접속 인원 ({selectedRoom.players.length} / 5~11명)
                    </span>
                    <span className="text-slate-400">
                      {PHASE_LABELS[selectedRoom.phase]} ·{' '}
                      {selectedRoom.mapType === 'QUICK' ? '짧은 여정' : '긴 여정'}
                    </span>
                  </div>

                  {selectedRoom.players.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-500">
                      플레이어들이 6자리 코드를 입력해 입장하기를 기다리는 중입니다.
                    </p>
                  ) : (
                    <ul className="flex flex-wrap gap-1.5">
                      {selectedRoom.players.map((p, idx) => (
                        <li
                          key={p.id}
                          className="rounded-lg border border-white/10 bg-[#121B29] px-2.5 py-1 text-xs font-medium text-slate-200"
                        >
                          {idx + 1}. {p.name}
                        </li>
                      ))}
                    </ul>
                  )}

                  {selectedRoom.players.length >= 5 &&
                    selectedRoom.players.length <= 11 &&
                    PLAYER_COUNT_CONFIGS[selectedRoom.players.length] && (
                      <p className="mt-2.5 border-t border-white/8 pt-2 text-[11px] text-slate-400">
                        시작 설정: 반란 기준{' '}
                        <strong className="text-slate-200">
                          {PLAYER_COUNT_CONFIGS[selectedRoom.players.length].mutinyThreshold}정
                        </strong>{' '}
                        · 비번 팻말{' '}
                        <strong className="text-slate-200">
                          {PLAYER_COUNT_CONFIGS[selectedRoom.players.length].offDutySigns}개
                        </strong>
                      </p>
                    )}
                </div>

                {/* 대기실 제어: 어드민도 플레이어로 참여 / 항해 시작 */}
                {selectedRoom.phase === 'LOBBY' && (
                  <div className="space-y-2.5">
                    <div className="flex gap-2">
                      <label htmlFor="admin-join-name" className="sr-only">
                        어드민 참가 닉네임
                      </label>
                      <input
                        id="admin-join-name"
                        type="text"
                        maxLength={12}
                        value={adminNickname}
                        onChange={(e) => setAdminNickname(e.target.value)}
                        placeholder="어드민도 직접 참여할 닉네임 (선택)"
                        className="min-h-10 min-w-0 flex-1 rounded-xl border border-white/12 bg-[#0B111A] px-3 text-xs text-slate-100 placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        disabled={busy || !adminNickname.trim()}
                        onClick={() => void handleAdminJoinPlayer(selectedRoom)}
                        className="min-h-10 shrink-0 rounded-xl border border-white/15 bg-white/8 px-3 text-xs font-semibold text-slate-200 hover:bg-white/15 disabled:opacity-40"
                      >
                        플레이어로 입장
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={
                        busy ||
                        selectedRoom.players.length < 5 ||
                        selectedRoom.players.length > 11
                      }
                      onClick={() => void handleStartRoom(selectedRoom)}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      {selectedRoom.players.length < 5
                        ? `항해 시작 (최소 5명 필요 · 현재 ${selectedRoom.players.length}명)`
                        : `항해 시작 (${selectedRoom.players.length}명)`}
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* 최근 개설된 방 목록 */}
            <section className="rounded-2xl border border-white/10 bg-[#121B29] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-100">개설된 방 목록</h2>
                <button
                  type="button"
                  onClick={() => void refreshData()}
                  aria-label="목록 새로고침"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-400 hover:text-slate-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              {rooms.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  개설된 방이 없습니다. 위에서 새 방을 생성해 주세요.
                </p>
              ) : (
                <ul className="space-y-2">
                  {rooms.map((r) => (
                    <li
                      key={r.roomCode}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                        selectedRoomCode === r.roomCode
                          ? 'border-amber-400/50 bg-amber-500/8'
                          : 'border-white/8 bg-[#0B111A]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold tracking-widest tabular-nums text-amber-300">
                            {r.roomCode}
                          </span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
                            {PHASE_LABELS[r.phase]}
                          </span>
                          <span className="text-[11px] tabular-nums text-slate-400">
                            {r.players.length}명
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatDateTime(r.createdAt)} ·{' '}
                          {r.mapType === 'QUICK' ? '짧은 여정' : '긴 여정'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedRoomCode(r.roomCode)}
                          className="min-h-8 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                        >
                          관리
                        </button>
                        <a
                          href={`#/board/${r.roomCode}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/10 px-2.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
                        >
                          보드
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : (
          /* 과거 게임 기록 탭 */
          <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121B29] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100">과거 항해 기록</h2>
              <button
                type="button"
                onClick={() => void refreshData()}
                aria-label="기록 새로고침"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-400 hover:text-slate-100"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* 세력별 승률 통계 요약 */}
            {history.length > 0 && (() => {
              const sailorWins = history.filter((h) => h.winner === 'SAILOR').length;
              const pirateWins = history.filter((h) => h.winner === 'PIRATE').length;
              const cultWins = history.filter((h) => h.winner === 'CULT').length;
              return (
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-xl border border-white/8 bg-[#0B111A] py-2">
                    <p className="text-[10px] text-slate-400">총 항해</p>
                    <p className="mt-0.5 text-sm font-extrabold tabular-nums text-slate-100">
                      {history.length}판
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-400/20 bg-sky-500/8 py-2">
                    <p className="text-[10px] text-sky-300/80">선원 승</p>
                    <p className="mt-0.5 text-sm font-extrabold tabular-nums text-sky-300">
                      {sailorWins}
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/8 py-2">
                    <p className="text-[10px] text-rose-300/80">해적 승</p>
                    <p className="mt-0.5 text-sm font-extrabold tabular-nums text-rose-300">
                      {pirateWins}
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-400/20 bg-amber-500/8 py-2">
                    <p className="text-[10px] text-amber-300/80">광신도 승</p>
                    <p className="mt-0.5 text-sm font-extrabold tabular-nums text-amber-300">
                      {cultWins}
                    </p>
                  </div>
                </div>
              );
            })()}

            {history.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                아직 완료된 게임 기록이 없습니다. 게임이 종료되면 자동으로 이곳에 저장됩니다.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {history.map((rec) => {
                  const isOpen = expandedHistoryId === rec.id;
                  const winBadge =
                    rec.winner === 'SAILOR'
                      ? 'bg-sky-500/20 text-sky-300'
                      : rec.winner === 'PIRATE'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300';

                  return (
                    <li
                      key={rec.id}
                      className="overflow-hidden rounded-xl border border-white/10 bg-[#0B111A]"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(isOpen ? null : rec.id)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left hover:bg-white/5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${winBadge}`}
                            >
                              <Trophy className="h-3 w-3" aria-hidden="true" />
                              {WINNER_LABELS[rec.winner]}
                            </span>
                            <span className="text-xs font-bold tracking-wider tabular-nums text-slate-300">
                              #{rec.roomCode}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {rec.playerCount}인 · {rec.rounds}라운드 ·{' '}
                              {rec.mapType === 'QUICK' ? '짧은 여정' : '긴 여정'}
                            </span>
                          </div>
                          <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {formatDateTime(rec.endedAt)} — {rec.winReason}
                          </p>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="space-y-3 border-t border-white/8 px-3.5 py-3">
                          {/* 최종 항로 지도 리플레이 */}
                          {rec.shipPath && rec.shipPath.length > 0 && (
                            <div>
                              <p className="mb-1.5 text-[11px] font-semibold text-slate-400">
                                최종 항로 지도
                              </p>
                              <SeaMapSvg state={buildReplayMapState(rec)} />
                            </div>
                          )}

                          <div>
                            <p className="mb-1.5 text-[11px] font-semibold text-slate-400">
                              플레이어 최종 세력 및 이력
                            </p>
                            <ul className="grid grid-cols-2 gap-1.5 text-xs">
                              {rec.players.map((p) => (
                                <li
                                  key={p.id}
                                  className="flex items-center justify-between gap-1 rounded-lg bg-[#121B29] px-2.5 py-1.5"
                                >
                                  <span
                                    className={
                                      p.isAlive
                                        ? 'truncate font-medium text-slate-200'
                                        : 'truncate text-slate-500 line-through'
                                    }
                                  >
                                    {p.name}
                                    {p.navHistoryCount > 0 ? ` (이력 ${p.navHistoryCount})` : ''}
                                  </span>
                                  <span className="shrink-0 text-[11px] font-semibold text-amber-300">
                                    {p.initialFaction !== p.finalFaction
                                      ? `${FACTION_LABELS[p.initialFaction]}→${FACTION_LABELS[p.finalFaction]}`
                                      : FACTION_LABELS[p.finalFaction]}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <p className="mb-1.5 text-[11px] font-semibold text-slate-400">
                              전체 항해 일지 ({rec.logs.length}건)
                            </p>
                            <ol className="max-h-48 space-y-1 overflow-y-auto pr-1 text-[11px] text-slate-300">
                              {rec.logs.map((l) => (
                                <li key={l.id} className="rounded bg-[#121B29] px-2.5 py-1.5">
                                  <span className="mr-1.5 font-bold text-sky-400">R{l.round}</span>
                                  {l.message}
                                </li>
                              ))}
                            </ol>
                          </div>

                          {/* 기록 삭제 (2단계 안전 확인) */}
                          <div className="flex justify-end border-t border-white/8 pt-2">
                            {confirmDeleteId === rec.id ? (
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-rose-300">정말 삭제할까요?</span>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-8 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs text-slate-300"
                                >
                                  취소
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteGameHistory(rec.id);
                                    setConfirmDeleteId(null);
                                    setExpandedHistoryId(null);
                                    await refreshData();
                                  }}
                                  className="min-h-8 rounded-lg bg-rose-500 px-2.5 text-xs font-bold text-white"
                                >
                                  삭제 확정
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(rec.id)}
                                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                기록 삭제
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
};
