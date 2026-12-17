import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
} from 'firebase/firestore';
import {
  EngineResult,
  GameAction,
  GameHistoryRecord,
  GameState,
  MapType,
} from '../engine/types';
import { createLobbyRoomState } from '../engine/setup';
import { dispatchGameAction } from '../engine/reducer';

/**
 * 실시간 방(6자리 숫자 코드) 및 과거 게임 기록 저장소
 * - .env에 VITE_FIREBASE_* 값이 설정되어 있으면 Firebase Firestore + 익명 인증으로
 *   서로 다른 스마트폰 간 실시간 동기화 및 영구 과거 기록 저장을 수행합니다.
 * - 설정값이 비어 있으면 로컬 브라우저 멀티 탭(localStorage + BroadcastChannel)으로
 *   동일하게 동작하여 즉시 테스트할 수 있습니다.
 */

const STORAGE_ROOM_PREFIX = 'ftk_room_v2_';
const STORAGE_HISTORY_KEY = 'ftk_history_v2';
const CHANNEL_PREFIX = 'ftk_room_ch_v2_';

interface FirebaseClients {
  app: FirebaseApp;
  db: Firestore;
}

let cachedClients: FirebaseClients | null = null;
let authPromise: Promise<void> | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(
    (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() &&
      (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim()
  );
}

async function getFirebaseClients(): Promise<FirebaseClients | null> {
  if (!isFirebaseConfigured()) return null;

  if (!cachedClients) {
    const firebaseConfig = {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
      appId: import.meta.env.VITE_FIREBASE_APP_ID as string,
    };
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    const db = getFirestore(app);
    cachedClients = { app, db };
  }

  if (!authPromise) {
    const auth = getAuth(cachedClients.app);
    authPromise = signInAnonymously(auth)
      .then(() => undefined)
      .catch(() => {
        authPromise = null;
      });
  }
  await authPromise;
  return cachedClients;
}

function buildHistoryRecord(state: GameState): GameHistoryRecord {
  const endedAt = state.endedAt ?? Date.now();
  return {
    id: `${state.roomCode}_${endedAt}`,
    roomCode: state.roomCode,
    mapType: state.mapType,
    playerCount: state.players.length,
    rounds: state.round,
    winner: state.winner!,
    winReason: state.winReason ?? '',
    createdAt: state.createdAt,
    endedAt,
    shipPath: state.shipPath,
    usedMapActionNodes: state.usedMapActionNodes,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      initialFaction: p.initialFaction,
      finalFaction: p.faction,
      isAlive: p.isAlive,
      navHistoryCount: p.navHistoryCount,
    })),
    logs: state.logs,
  };
}

// --- 로컬 폴백 헬퍼 ---

function saveLocalRoom(state: GameState): void {
  localStorage.setItem(`${STORAGE_ROOM_PREFIX}${state.roomCode}`, JSON.stringify(state));
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel(`${CHANNEL_PREFIX}${state.roomCode}`);
    ch.postMessage({ type: 'STATE_UPDATE', state });
    ch.close();
  }
}

function loadLocalRoom(roomCode: string): GameState | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_ROOM_PREFIX}${roomCode}`);
    return raw ? (JSON.parse(raw) as GameState) : null;
  } catch {
    return null;
  }
}

function saveLocalHistory(record: GameHistoryRecord): void {
  try {
    const list = loadLocalHistory();
    if (list.some((r) => r.id === record.id)) return;
    const next = [record, ...list].slice(0, 50);
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function loadLocalHistory(): GameHistoryRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as GameHistoryRecord[]) : [];
  } catch {
    return [];
  }
}

// --- 공용 API ---

/** 어드민 전용: 6자리 숫자 방 코드로 대기실 생성 */
export async function createRoom(mapType: MapType): Promise<GameState> {
  const state = createLobbyRoomState({ mapType });
  const fb = await getFirebaseClients();
  if (fb) {
    await setDoc(doc(fb.db, 'rooms', state.roomCode), state);
  } else {
    saveLocalRoom(state);
  }
  return state;
}

/** 방 코드로 현재 상태 단발 조회 (입장 시 방 존재 확인용) */
export async function fetchRoom(roomCode: string): Promise<GameState | null> {
  const fb = await getFirebaseClients();
  if (fb) {
    const snap = await getDoc(doc(fb.db, 'rooms', roomCode));
    return snap.exists() ? (snap.data() as GameState) : null;
  }
  return loadLocalRoom(roomCode);
}

/** 실시간 방 상태 구독 (플레이어 화면 & 공용 보드 화면 공통) */
export function subscribeRoom(
  roomCode: string,
  onUpdate: (state: GameState | null) => void
): () => void {
  let active = true;
  let unsubFirestore: (() => void) | null = null;
  let channel: BroadcastChannel | null = null;

  const start = async () => {
    const fb = await getFirebaseClients();
    if (!active) return;

    if (fb) {
      unsubFirestore = onSnapshot(doc(fb.db, 'rooms', roomCode), (snap) => {
        if (!active) return;
        onUpdate(snap.exists() ? (snap.data() as GameState) : null);
      });
      return;
    }

    onUpdate(loadLocalRoom(roomCode));
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(`${CHANNEL_PREFIX}${roomCode}`);
      channel.onmessage = (event: MessageEvent) => {
        if (event.data?.type === 'STATE_UPDATE') {
          onUpdate(event.data.state as GameState);
        }
      };
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === `${STORAGE_ROOM_PREFIX}${roomCode}`) {
        onUpdate(e.newValue ? (JSON.parse(e.newValue) as GameState) : null);
      }
    };
    window.addEventListener('storage', onStorage);
    unsubFirestore = () => window.removeEventListener('storage', onStorage);
  };

  void start();

  return () => {
    active = false;
    unsubFirestore?.();
    channel?.close();
  };
}

/**
 * 원자적 액션 실행 (동시 반란 투표 시 데이터 덮어쓰기 방지)
 * - 게임이 GAME_OVER로 전환되는 순간 과거 기록(history)에도 자동 저장됩니다.
 */
export async function dispatchRoomAction(
  roomCode: string,
  action: GameAction
): Promise<EngineResult> {
  const fb = await getFirebaseClients();

  if (fb) {
    const roomRef = doc(fb.db, 'rooms', roomCode);
    let finalResult: EngineResult = { ok: false, error: '방을 찾을 수 없습니다.' };

    await runTransaction(fb.db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        finalResult = { ok: false, error: '존재하지 않는 방 코드입니다.' };
        return;
      }
      const prev = snap.data() as GameState;
      const res = dispatchGameAction(prev, action);
      finalResult = res;
      if (!res.ok) return;

      tx.set(roomRef, res.state);
      if (prev.phase !== 'GAME_OVER' && res.state.phase === 'GAME_OVER' && res.state.winner) {
        const record = buildHistoryRecord(res.state);
        tx.set(doc(fb.db, 'history', record.id), record);
      }
    });

    return finalResult;
  }

  // 로컬 모드 실행
  const prev = loadLocalRoom(roomCode);
  if (!prev) {
    return { ok: false, error: '존재하지 않는 방 코드입니다.' };
  }
  const res = dispatchGameAction(prev, action);
  if (!res.ok) return res;

  saveLocalRoom(res.state);
  if (prev.phase !== 'GAME_OVER' && res.state.phase === 'GAME_OVER' && res.state.winner) {
    saveLocalHistory(buildHistoryRecord(res.state));
  }
  return res;
}

/** 어드민 전용: 최근 진행 중인/개설된 방 목록 조회 (로컬 모드용 포함) */
export async function listActiveRooms(): Promise<GameState[]> {
  const fb = await getFirebaseClients();
  if (fb) {
    const q = query(collection(fb.db, 'rooms'), orderBy('createdAt', 'desc'), limit(15));
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => d.data() as GameState);
  }

  const rooms: GameState[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith(STORAGE_ROOM_PREFIX)) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) rooms.push(JSON.parse(raw) as GameState);
      } catch {
        // skip
      }
    }
  }
  return rooms.sort((a, b) => b.createdAt - a.createdAt);
}

/** 어드민 전용: 과거 완료된 게임 기록 목록 조회 */
export async function listGameHistory(): Promise<GameHistoryRecord[]> {
  const fb = await getFirebaseClients();
  if (fb) {
    const q = query(collection(fb.db, 'history'), orderBy('endedAt', 'desc'), limit(50));
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => d.data() as GameHistoryRecord);
  }
  return loadLocalHistory();
}

/** 어드민 전용: 과거 기록 1건 삭제 (테스트 기록 정리용) */
export async function deleteGameHistory(recordId: string): Promise<void> {
  const fb = await getFirebaseClients();
  if (fb) {
    await deleteDoc(doc(fb.db, 'history', recordId));
    return;
  }
  const next = loadLocalHistory().filter((r) => r.id !== recordId);
  localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(next));
}
