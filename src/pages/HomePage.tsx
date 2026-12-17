import React, { useState } from 'react';
import { Anchor, Lock, LogIn, Monitor } from 'lucide-react';
import { dispatchRoomAction, fetchRoom } from '../services/roomStore';
import { getOrCreatePlayerId } from '../services/adminAuth';

interface HomePageProps {
  onJoinedRoom: (roomCode: string) => void;
  onOpenBoard: (roomCode: string) => void;
  onOpenAdmin: () => void;
}

/**
 * 피드 더 크라켄 홈 화면 (모바일 세로 최적화 · 미니멀)
 * - 일반 플레이어: 6자리 숫자 방 코드 + 닉네임으로 입장
 * - 공용 보드: 6자리 숫자 코드로 가로 전용 테이블 보드 입장
 * - 어드민: 우측 상단 자물쇠 버튼으로 비밀번호 인증 후 방 생성 및 과거 기록 관리
 */
export const HomePage: React.FC<HomePageProps> = ({
  onJoinedRoom,
  onOpenBoard,
  onOpenAdmin,
}) => {
  const [roomCode, setRoomCode] = useState('');
  const [nickname, setNickname] = useState('');
  const [boardCode, setBoardCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const handleRoomCodeChange = (value: string, setter: (v: string) => void) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 6);
    setter(digitsOnly);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (roomCode.length !== 6) {
      setError('숫자 6자리 방 코드를 입력해 주세요.');
      return;
    }
    const cleanName = nickname.trim();
    if (!cleanName) {
      setError('닉네임을 입력해 주세요.');
      return;
    }

    setJoining(true);
    try {
      const existing = await fetchRoom(roomCode);
      if (!existing) {
        setError('존재하지 않는 방 코드입니다.');
        return;
      }

      const playerId = getOrCreatePlayerId();

      // 이미 참여 중인 플레이어의 재접속이라면 바로 입장
      if (existing.players.some((p) => p.id === playerId)) {
        onJoinedRoom(roomCode);
        return;
      }

      // 같은 닉네임으로 진행 중인 방에 재입장하려는 경우 안내
      if (existing.phase !== 'LOBBY') {
        setError('이미 항해가 시작된 방입니다.');
        return;
      }

      const res = await dispatchRoomAction(roomCode, {
        type: 'JOIN_LOBBY',
        playerId,
        name: cleanName,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onJoinedRoom(roomCode);
    } finally {
      setJoining(false);
    }
  };

  const handleBoardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (boardCode.length === 6) {
      onOpenBoard(boardCode);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between px-4 py-6">
      {/* 상단 어드민 진입 버튼 */}
      <header className="flex items-center justify-end">
        <button
          type="button"
          onClick={onOpenAdmin}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#121B29] px-3 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-slate-100"
        >
          <Lock className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          어드민
        </button>
      </header>

      <main className="my-auto space-y-5 py-6">
        {/* 미니멀 타이틀 */}
        <div className="text-center">
          <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-[#121B29] text-sky-400">
            <Anchor className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-50">
            피드 더 크라켄
          </h1>
        </div>

        {/* 6자리 숫자 방 입장 카드 */}
        <form
          onSubmit={handleJoinSubmit}
          className="space-y-4 rounded-2xl border border-white/10 bg-[#121B29] p-5"
        >
          <div>
            <label
              htmlFor="join-room-code"
              className="mb-1.5 block text-xs font-semibold text-slate-400"
            >
              방 코드 (숫자 6자리)
            </label>
            <input
              id="join-room-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={roomCode}
              onChange={(e) => handleRoomCodeChange(e.target.value, setRoomCode)}
              placeholder="000000"
              required
              className="min-h-12 w-full rounded-xl border border-white/12 bg-[#0B111A] px-4 text-center text-xl font-extrabold tracking-[0.3em] tabular-nums text-slate-100 placeholder:tracking-[0.3em] placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="join-nickname"
              className="mb-1.5 block text-xs font-semibold text-slate-400"
            >
              닉네임
            </label>
            <input
              id="join-nickname"
              type="text"
              maxLength={12}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="사용할 이름 입력"
              required
              className="min-h-11 w-full rounded-xl border border-white/12 bg-[#0B111A] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs text-rose-200"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={joining || roomCode.length !== 6 || !nickname.trim()}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {joining ? '입장 중...' : '방 입장하기'}
          </button>
        </form>

        {/* 공용 보드 입장 카드 */}
        <form
          onSubmit={handleBoardSubmit}
          className="rounded-2xl border border-white/10 bg-[#121B29] p-4"
        >
          <div className="mb-2.5 flex items-center gap-2">
            <Monitor className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-100">공용 보드 화면</h2>
          </div>
          <div className="flex gap-2">
            <label htmlFor="board-room-code" className="sr-only">
              공용 보드 방 코드 6자리
            </label>
            <input
              id="board-room-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={boardCode}
              onChange={(e) => handleRoomCodeChange(e.target.value, setBoardCode)}
              placeholder="숫자 6자리"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/12 bg-[#0B111A] px-3.5 text-sm font-bold tracking-[0.2em] tabular-nums text-slate-100 placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={boardCode.length !== 6}
              className="min-h-11 shrink-0 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 text-xs font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-40"
            >
              보드 열기
            </button>
          </div>
        </form>
      </main>

      <footer className="text-center text-[11px] text-slate-600">
        Feed the Kraken
      </footer>
    </div>
  );
};
