import {
  CultRitualType,
  Faction,
  GameState,
  MapType,
  NavigationCard,
  Player,
} from './types';
import { getSeaMap } from './maps';

/**
 * 피드 더 크라켄 공식 설명서(5·7쪽) 인원별 세팅 테이블 (5~11인)
 */
export interface PlayerCountConfig {
  sailors: number;
  pirates: number;
  cultLeader: number;
  cultists: number;
  /** 5인 전용: 선원 3 + 해적 2 풀에서 무작위 1개 비공개 제거 여부 */
  dropOneFromSailorPiratePool?: boolean;
  mutinyThreshold: number;
  offDutySigns: 1 | 2 | 3;
  recommendedMap: MapType;
}

export const PLAYER_COUNT_CONFIGS: Record<number, PlayerCountConfig> = {
  5: {
    sailors: 3,
    pirates: 2,
    cultLeader: 1,
    cultists: 0,
    dropOneFromSailorPiratePool: true,
    mutinyThreshold: 3,
    offDutySigns: 1,
    recommendedMap: 'QUICK',
  },
  6: {
    sailors: 3,
    pirates: 2,
    cultLeader: 1,
    cultists: 0,
    mutinyThreshold: 3,
    offDutySigns: 1,
    recommendedMap: 'QUICK',
  },
  7: {
    sailors: 4,
    pirates: 2,
    cultLeader: 1,
    cultists: 0,
    mutinyThreshold: 3,
    offDutySigns: 2,
    recommendedMap: 'QUICK',
  },
  8: {
    sailors: 4,
    pirates: 3,
    cultLeader: 1,
    cultists: 0,
    mutinyThreshold: 4,
    offDutySigns: 2,
    recommendedMap: 'LONG',
  },
  9: {
    sailors: 5,
    pirates: 3,
    cultLeader: 1,
    cultists: 0,
    mutinyThreshold: 4,
    offDutySigns: 3,
    recommendedMap: 'LONG',
  },
  10: {
    sailors: 5,
    pirates: 4,
    cultLeader: 1,
    cultists: 0,
    mutinyThreshold: 5,
    offDutySigns: 3,
    recommendedMap: 'LONG',
  },
  11: {
    sailors: 5,
    pirates: 4,
    cultLeader: 1,
    cultists: 1,
    mutinyThreshold: 5,
    offDutySigns: 3,
    recommendedMap: 'LONG',
  },
};

/** 결정론적 테스트도 가능하도록 외부 rng를 받는 피셔-예이츠 셔플 */
export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 공식 설명서(4쪽·6쪽) 항해 카드 덱 정확 구성 (긴 여정 23장 / 짧은 여정 19장)
 */
export function buildNavigationDeck(
  mapType: MapType,
  rng: () => number = Math.random
): NavigationCard[] {
  const cards: NavigationCard[] = [];
  let seq = 1;
  const pushCards = (
    direction: NavigationCard['direction'],
    action: NavigationCard['action'],
    count: number
  ) => {
    for (let i = 0; i < count; i += 1) {
      cards.push({ id: `nav_${seq++}`, direction, action });
    }
  };

  // 동쪽(파란색 — 블루워터 베이)
  pushCards('EAST', 'DRUNK', mapType === 'QUICK' ? 3 : 4);
  pushCards('EAST', 'DISARMED', 2);

  // 서쪽(빨간색 — 크림슨 코브)
  pushCards('WEST', 'DRUNK', 5);
  pushCards('WEST', 'MERMAID', 2);
  pushCards('WEST', 'TELESCOPE', 2);
  if (mapType === 'LONG') {
    pushCards('WEST', 'ARMED', 2);
  }

  // 북쪽(노란색 — 크라켄)
  pushCards('NORTH', 'CULT_UPRISING', mapType === 'QUICK' ? 5 : 6);

  return shuffle(cards, rng);
}

/** 공식 광신도 의식 카드 5장 (개종 3, 총 보관함 1, 광신도 선실 수색 1) */
export function buildCultRitualDeck(rng: () => number = Math.random): CultRitualType[] {
  const rituals: CultRitualType[] = [
    'CONVERSION',
    'CONVERSION',
    'CONVERSION',
    'GUN_STASH',
    'CULT_CABIN_SEARCH',
  ];
  return shuffle(rituals, rng);
}

/** 숫자 6자리 방 코드 생성 (100000 ~ 999999) */
export function generateRoomCode(rng: () => number = Math.random): string {
  const num = 100000 + Math.floor(rng() * 900000);
  return String(num);
}

/**
 * 어드민이 새 방을 개설할 때 생성하는 대기실(LOBBY) 초기 상태
 */
export function createLobbyRoomState(options?: {
  roomCode?: string;
  mapType?: MapType;
  rng?: () => number;
}): GameState {
  const rng = options?.rng ?? Math.random;
  const mapType = options?.mapType ?? 'QUICK';
  const seaMap = getSeaMap(mapType);
  const roomCode = options?.roomCode ?? generateRoomCode(rng);

  return {
    roomCode,
    createdAt: Date.now(),
    endedAt: null,
    mapType,
    phase: 'LOBBY',
    round: 0,
    players: [],
    shipNodeId: seaMap.startNodeId,
    shipPath: [seaMap.startNodeId],
    usedMapActionNodes: [],
    supplyLineCrossed: false,
    cultConversionCount: 0,
    captainId: '',
    lieutenantId: null,
    navigatorId: null,
    mutinyThreshold: 3,
    offDutySignsCount: 1,
    mutinyVotes: {},
    mutinyTieCandidates: [],
    mutinyTieEliminatorId: null,
    lastMutinyResult: null,
    navDeck: [],
    discardPile: [],
    pendingDrawCards: [],
    logbookCards: [],
    activeNavCard: null,
    pendingMapAction: null,
    navActionSubPhase: null,
    navActionActorId: null,
    telescopeCard: null,
    mermaidCards: [],
    cultRitualDeck: [],
    activeCultRitual: null,
    privateNotices: [],
    winner: null,
    winReason: null,
    logs: [
      {
        id: 'log_lobby',
        round: 0,
        tone: 'info',
        message: `방 [${roomCode}]이 개설되었습니다. 6자리 방 코드로 5~11명이 입장하면 항해를 시작합니다.`,
      },
    ],
  };
}

export interface CreateGameOptions {
  playerSpecs: Array<{ id: string; name: string; isBot?: boolean }>;
  mapType?: MapType;
  roomCode?: string;
  createdAt?: number;
  rng?: () => number;
}

/**
 * 5~11명의 플레이어 목록으로 공식 규칙서 그대로 항해를 시작하는 상태 생성
 */
export function createInitialGameState(options: CreateGameOptions): GameState {
  const { playerSpecs, rng = Math.random } = options;
  const count = playerSpecs.length;
  const config = PLAYER_COUNT_CONFIGS[count];

  if (!config) {
    throw new Error(`피드 더 크라켄은 5명에서 11명까지 플레이할 수 있습니다. (현재 ${count}명)`);
  }

  const mapType = options.mapType ?? config.recommendedMap;
  const seaMap = getSeaMap(mapType);

  // 인원별 세력 풀 구성 (5인 특수 규칙: 선원 3 + 해적 2 중 비공개 1개 제거 후 광신도 우두머리 합류)
  let baseCrewPool: Faction[] = [
    ...Array<Faction>(config.sailors).fill('SAILOR'),
    ...Array<Faction>(config.pirates).fill('PIRATE'),
  ];
  if (config.dropOneFromSailorPiratePool) {
    baseCrewPool = shuffle(baseCrewPool, rng).slice(0, baseCrewPool.length - 1);
  }

  const factionPool: Faction[] = [
    ...baseCrewPool,
    ...Array<Faction>(config.cultLeader).fill('CULT_LEADER'),
    ...Array<Faction>(config.cultists).fill('CULTIST'),
  ];
  const shuffledFactions = shuffle(factionPool, rng);

  const players: Player[] = playerSpecs.map((spec, index) => ({
    id: spec.id,
    name: spec.name,
    isBot: Boolean(spec.isBot),
    seatIndex: index,
    initialFaction: shuffledFactions[index],
    faction: shuffledFactions[index],
    guns: 3, // 공식 규칙: 전원 총 3정으로 시작
    isAlive: true,
    isMuted: false,
    isOffDuty: false,
    isUnconvertible: false,
    floggingReveal: null,
    navHistoryCount: 0,
    hasSeenRole: Boolean(spec.isBot),
  }));

  const initialCaptain = players[Math.floor(rng() * players.length)];
  const roomCode = options.roomCode ?? generateRoomCode(rng);

  return {
    roomCode,
    createdAt: options.createdAt ?? Date.now(),
    endedAt: null,
    mapType,
    phase: players.every((p) => p.hasSeenRole) ? 'APPOINT_CREW' : 'ROLE_REVEAL',
    round: 1,
    players,
    shipNodeId: seaMap.startNodeId,
    shipPath: [seaMap.startNodeId],
    usedMapActionNodes: [],
    supplyLineCrossed: false,
    cultConversionCount: 0,
    captainId: initialCaptain.id,
    lieutenantId: null,
    navigatorId: null,
    mutinyThreshold: config.mutinyThreshold,
    offDutySignsCount: config.offDutySigns,
    mutinyVotes: {},
    mutinyTieCandidates: [],
    mutinyTieEliminatorId: null,
    lastMutinyResult: null,
    navDeck: buildNavigationDeck(mapType, rng),
    discardPile: [],
    pendingDrawCards: [],
    logbookCards: [],
    activeNavCard: null,
    pendingMapAction: null,
    navActionSubPhase: null,
    navActionActorId: null,
    telescopeCard: null,
    mermaidCards: [],
    cultRitualDeck: buildCultRitualDeck(rng),
    activeCultRitual: null,
    privateNotices: [],
    winner: null,
    winReason: null,
    logs: [
      {
        id: 'log_init',
        round: 1,
        tone: 'info',
        message: `${count}인 항해 시작! (${seaMap.name} · 반란 기준 ${config.mutinyThreshold}정 · 비번 팻말 ${config.offDutySigns}개 · 초대 선장: ${initialCaptain.name})`,
      },
    ],
  };
}
