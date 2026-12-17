import {
  Direction,
  EngineResult,
  FloggingCard,
  GameAction,
  GameLogEntry,
  GameState,
  NavigationCard,
  Player,
} from './types';
import { getSeaMap } from './maps';
import { createInitialGameState, shuffle } from './setup';
import {
  CULT_RITUAL_LABELS,
  DIRECTION_SHORT,
  FLOGGING_LABELS,
  MAP_ACTION_LABELS,
  NAV_ACTION_LABELS,
} from './labels';

/**
 * 피드 더 크라켄 핵심 규칙 상태 머신 (Pure Reducer)
 * 공식 한국어 설명서(팝콘게임즈/Funtails)의 모든 규칙과 비밀 격리를 엄격히 강제합니다.
 */

let logCounter = 1;
let noticeCounter = 1;

function nextLogId(): string {
  return `log_${Date.now()}_${logCounter++}`;
}

function nextNoticeId(): string {
  return `notice_${Date.now()}_${noticeCounter++}`;
}

function appendLog(
  state: GameState,
  tone: GameLogEntry['tone'],
  message: string
): GameLogEntry[] {
  return [...state.logs, { id: nextLogId(), round: state.round, tone, message }];
}

function getPlayer(state: GameState, playerId: string): Player | undefined {
  return state.players.find((p) => p.id === playerId);
}

/**
 * 공식 11쪽 "다시 섞기": 항해 단계 시작 전 뽑을 카드 더미가 4장 미만이면
 * 남은 뽑을 더미와 심해 버림패를 합쳐서 새로 섞습니다.
 */
function ensureNavDeckReadyBeforeNavigation(
  deck: NavigationCard[],
  discardPile: NavigationCard[],
  rng: () => number
): { nextDeck: NavigationCard[]; nextDiscard: NavigationCard[]; reshuffled: boolean } {
  if (deck.length < 4 && discardPile.length > 0) {
    return {
      nextDeck: shuffle([...deck, ...discardPile], rng),
      nextDiscard: [],
      reshuffled: true,
    };
  }
  return { nextDeck: deck, nextDiscard: discardPile, reshuffled: false };
}

/**
 * 덱에서 N장 뽑기 (덱이 부족하면 심해 버림패를 자동 리셔플하여 보충)
 */
function drawFromDeck(
  deck: NavigationCard[],
  discardPile: NavigationCard[],
  count: number,
  rng: () => number
): { drawn: NavigationCard[]; nextDeck: NavigationCard[]; nextDiscard: NavigationCard[] } {
  let workingDeck = [...deck];
  let workingDiscard = [...discardPile];
  const drawn: NavigationCard[] = [];

  for (let i = 0; i < count; i += 1) {
    if (workingDeck.length === 0) {
      if (workingDiscard.length === 0) break;
      workingDeck = shuffle(workingDiscard, rng);
      workingDiscard = [];
    }
    const card = workingDeck.shift();
    if (card) drawn.push(card);
  }

  return { drawn, nextDeck: workingDeck, nextDiscard: workingDiscard };
}

/**
 * 현재 선장이 부선장/항해사로 임명할 수 있는 유효 플레이어 목록 계산
 */
export function getEligibleCrewCandidates(state: GameState): {
  candidates: Player[];
  offDutyWaived: boolean;
} {
  const aliveNonCaptain = state.players.filter(
    (p) => p.isAlive && p.id !== state.captainId
  );
  const rested = aliveNonCaptain.filter((p) => !p.isOffDuty);

  if (rested.length >= 2) {
    return { candidates: rested, offDutyWaived: false };
  }
  return { candidates: aliveNonCaptain, offDutyWaived: true };
}

/**
 * 항해사 투신 시 긴급 항해사 후보 목록 (비번 허용, 현 선장·부선장 제외)
 */
export function getEmergencyNavigatorCandidates(state: GameState): Player[] {
  return state.players.filter(
    (p) => p.isAlive && p.id !== state.captainId && p.id !== state.lieutenantId
  );
}

/**
 * 지도 행동 대상 후보 (현 선장 본인을 제외한 모든 생존자)
 */
export function getMapActionTargets(state: GameState): Player[] {
  return state.players.filter((p) => p.isAlive && p.id !== state.captainId);
}

/**
 * 광신도 개종 가능 대상 후보 (설명서 15쪽 기준)
 * - 생존자이며, 광신도 우두머리 본인이 아니고,
 * - 선실 수색 또는 채찍질을 당한 이력(isUnconvertible)이 없어야 합니다.
 * - 설명서 15쪽: 이미 광신도인 플레이어도 다시 선택될 수 있습니다(특히 11인 초기 광신도).
 */
export function getConvertibleTargets(state: GameState): Player[] {
  return state.players.filter(
    (p) => p.isAlive && p.faction !== 'CULT_LEADER' && !p.isUnconvertible
  );
}

/**
 * 만취(DRUNK) 시 다음 선장 계산
 * - 혀 잘린(isMuted) 플레이어는 제외하고, 이력(navHistoryCount) 최소 시계 방향 다음 생존자
 */
export function findNextDrunkCaptain(state: GameState): Player | null {
  const total = state.players.length;
  const currentCaptain = getPlayer(state, state.captainId);
  if (!currentCaptain) return null;

  const clockwiseEligible: Player[] = [];
  const clockwiseAllAlive: Player[] = [];
  for (let offset = 1; offset < total; offset += 1) {
    const idx = (currentCaptain.seatIndex + offset) % total;
    const candidate = state.players.find((p) => p.seatIndex === idx);
    if (candidate && candidate.isAlive) {
      clockwiseAllAlive.push(candidate);
      if (!candidate.isMuted) {
        clockwiseEligible.push(candidate);
      }
    }
  }

  const pool = clockwiseEligible.length > 0 ? clockwiseEligible : clockwiseAllAlive;
  if (pool.length === 0) return null;

  let best = pool[0];
  for (const c of pool) {
    if (c.navHistoryCount < best.navHistoryCount) {
      best = c;
    }
  }
  return best;
}

/**
 * 라운드 종료 처리 및 인원별 공식 비번 팻말 배정
 * - 5~6인(1개): 항해사
 * - 7~8인(2개): 항해사, 부선장
 * - 9~11인(3개): 항해사, 부선장, 선장
 */
function finishRound(
  state: GameState,
  roundCaptainId: string = state.captainId
): GameState {
  const officerPriority = [
    state.navigatorId,
    state.lieutenantId,
    roundCaptainId,
  ].filter((id): id is string => Boolean(id));

  const offDutyAssignedIds = new Set<string>();
  for (const officerId of officerPriority) {
    if (offDutyAssignedIds.size >= state.offDutySignsCount) break;
    const p = state.players.find((x) => x.id === officerId);
    if (p && p.isAlive) {
      offDutyAssignedIds.add(p.id);
    }
  }

  const updatedPlayers = state.players.map((p) => ({
    ...p,
    isOffDuty: offDutyAssignedIds.has(p.id),
  }));

  let nextCaptainId = state.captainId;
  const captain = updatedPlayers.find((p) => p.id === nextCaptainId);
  if (!captain || !captain.isAlive) {
    const fallback =
      updatedPlayers.find((p) => p.isAlive && !p.isMuted) ??
      updatedPlayers.find((p) => p.isAlive);
    if (fallback) nextCaptainId = fallback.id;
  }

  const offDutyNames = updatedPlayers
    .filter((p) => p.isOffDuty)
    .map((p) => p.name)
    .join(', ');

  return {
    ...state,
    phase: 'APPOINT_CREW',
    round: state.round + 1,
    players: updatedPlayers,
    captainId: nextCaptainId,
    lieutenantId: null,
    navigatorId: null,
    mutinyVotes: {},
    mutinyTieCandidates: [],
    mutinyTieEliminatorId: null,
    pendingDrawCards: [],
    logbookCards: [],
    activeNavCard: null,
    pendingMapAction: null,
    navActionSubPhase: null,
    navActionActorId: null,
    telescopeCard: null,
    mermaidCards: [],
    activeCultRitual: null,
    logs: appendLog(
      state,
      'info',
      `라운드 ${state.round} 종료 — 비번 팻말(${state.offDutySignsCount}개) 배정: [${offDutyNames || '없음'}]`
    ),
  };
}

/**
 * 광신도 집회(CULT_UPRISING) 의식 단계 진입
 */
function startCultRitual(state: GameState): GameState {
  const cultLeader = state.players.find(
    (p) => p.faction === 'CULT_LEADER' && p.isAlive
  );

  if (!cultLeader) {
    return finishRound({
      ...state,
      logs: appendLog(
        state,
        'cult',
        '광신도 집회가 발동했으나 우두머리가 생존해 있지 않아 의식이 취소되었습니다.'
      ),
    });
  }

  if (state.cultRitualDeck.length === 0) {
    return finishRound({
      ...state,
      logs: appendLog(
        state,
        'cult',
        '남은 광신도 의식 카드가 없어 이번 집회는 종료됩니다.'
      ),
    });
  }

  const [ritual, ...restDeck] = state.cultRitualDeck;

  return {
    ...state,
    phase: 'CULT_RITUAL',
    cultRitualDeck: restDeck,
    activeCultRitual: ritual,
    logs: appendLog(
      state,
      'cult',
      `광신도 집회 발동! 의식 카드 [${CULT_RITUAL_LABELS[ritual]}]이(가) 공개되었습니다.`
    ),
  };
}

/**
 * 항해 카드 특수 행동 해결 단계로 진입
 */
function proceedToNavCardAction(
  state: GameState,
  rng: () => number
): GameState {
  const card = state.activeNavCard;
  if (!card || card.action === 'NONE') {
    return finishRound(state);
  }

  switch (card.action) {
    case 'DRUNK': {
      const roundCaptainId = state.captainId;
      const nextCaptain = findNextDrunkCaptain(state);
      if (!nextCaptain) return finishRound(state, roundCaptainId);
      const nextState: GameState = {
        ...state,
        captainId: nextCaptain.id,
        logs: appendLog(
          state,
          'info',
          `[만취] 선장이 술에 취했습니다! 혀 잘리지 않은 선원 중 이력이 가장 적은 시계 방향 선원 [${nextCaptain.name}]이(가) 새 선장이 됩니다.`
        ),
      };
      return finishRound(nextState, roundCaptainId);
    }

    case 'ARMED': {
      if (!state.navigatorId) return finishRound(state);
      const nav = getPlayer(state, state.navigatorId);
      if (!nav || !nav.isAlive) return finishRound(state);

      const players = state.players.map((p) =>
        p.id === nav.id ? { ...p, guns: p.guns + 1 } : p
      );
      return finishRound({
        ...state,
        players,
        logs: appendLog(
          state,
          'pirate',
          `[무장 완료] 항해사 [${nav.name}]이(가) 총 1정을 획득했습니다.`
        ),
      });
    }

    case 'DISARMED': {
      if (!state.navigatorId) return finishRound(state);
      const nav = getPlayer(state, state.navigatorId);
      if (!nav || !nav.isAlive) return finishRound(state);

      const nextGuns = Math.max(0, nav.guns - 1);
      const players = state.players.map((p) =>
        p.id === nav.id ? { ...p, guns: nextGuns } : p
      );
      return finishRound({
        ...state,
        players,
        logs: appendLog(
          state,
          'sailor',
          `[무장 해제] 항해사 [${nav.name}]이(가) 총 1정을 버렸습니다. (남은 총: ${nextGuns}정)`
        ),
      });
    }

    case 'MERMAID': {
      const targets = getMapActionTargets(state);
      if (state.discardPile.length === 0 || targets.length === 0) {
        return finishRound({
          ...state,
          logs: appendLog(
            state,
            'info',
            '[인어] 심해에 버려진 카드가 없어 효과가 생략되었습니다.'
          ),
        });
      }
      return {
        ...state,
        phase: 'NAV_CARD_ACTION',
        navActionSubPhase: 'MERMAID_PICK_PLAYER',
        navActionActorId: state.captainId,
        logs: appendLog(
          state,
          'pirate',
          '[인어] 선장이 최근 버려진 항해 카드 3장을 몰래 열람할 플레이어를 지명합니다.'
        ),
      };
    }

    case 'TELESCOPE': {
      const targets = getMapActionTargets(state);
      if (targets.length === 0) return finishRound(state);
      let nextDeck = state.navDeck;
      let nextDiscard = state.discardPile;
      if (nextDeck.length === 0 && nextDiscard.length > 0) {
        nextDeck = shuffle(nextDiscard, rng);
        nextDiscard = [];
      }
      if (nextDeck.length === 0) return finishRound(state);

      return {
        ...state,
        navDeck: nextDeck,
        discardPile: nextDiscard,
        phase: 'NAV_CARD_ACTION',
        navActionSubPhase: 'TELESCOPE_PICK_PLAYER',
        navActionActorId: state.captainId,
        logs: appendLog(
          state,
          'pirate',
          '[망원경] 선장이 항해 덱 맨 위 카드를 확인하고 처리할 플레이어를 지명합니다.'
        ),
      };
    }

    case 'CULT_UPRISING':
      return startCultRitual(state);

    default:
      return finishRound(state);
  }
}

/**
 * 배 이동 및 도착 칸 판정 (승리 -> 보급로 -> 지도 행동 -> 항해 카드 행동)
 */
function resolveShipMove(
  state: GameState,
  playedCard: NavigationCard,
  rng: () => number
): GameState {
  const seaMap = getSeaMap(state.mapType);
  const currentNode = seaMap.nodes[state.shipNodeId];
  const nextNodeId = currentNode?.next[playedCard.direction];

  if (!nextNodeId || !seaMap.nodes[nextNodeId]) {
    return finishRound(state);
  }

  const nextNode = seaMap.nodes[nextNodeId];
  const toneByDir: Record<Direction, GameLogEntry['tone']> = {
    WEST: 'pirate',
    NORTH: 'cult',
    EAST: 'sailor',
  };

  let players = state.players.map((p) =>
    p.id === state.captainId ? { ...p, navHistoryCount: p.navHistoryCount + 1 } : p
  );

  let logs = appendLog(
    state,
    toneByDir[playedCard.direction],
    `배가 ${DIRECTION_SHORT[playedCard.direction]} 방향 [${nextNode.label}] 칸으로 이동했습니다! (${NAV_ACTION_LABELS[playedCard.action]})`
  );

  // 긴 여정 전용 보급로(설명서 12쪽)
  let supplyLineCrossed = state.supplyLineCrossed;
  if (
    seaMap.hasSupplyLine &&
    !supplyLineCrossed &&
    currentNode.zone === 'SOUTH' &&
    nextNode.zone === 'NORTH'
  ) {
    supplyLineCrossed = true;
    const refilledNames: string[] = [];
    players = players.map((p) => {
      if (p.isAlive && p.guns < 3) {
        refilledNames.push(p.name);
        return { ...p, guns: 3 };
      }
      return p;
    });
    logs = [
      ...logs,
      {
        id: nextLogId(),
        round: state.round,
        tone: 'info',
        message:
          refilledNames.length > 0
            ? `[보급로 통과] 총 3정 미만 선원(${refilledNames.join(', ')})의 총이 3정으로 보충되었습니다!`
            : '[보급로 통과] 이미 모든 생존 선원이 총 3정 이상을 소지하고 있습니다.',
      },
    ];
  }

  const nextState: GameState = {
    ...state,
    players,
    shipNodeId: nextNode.id,
    shipPath: [...state.shipPath, nextNode.id],
    supplyLineCrossed,
    activeNavCard: playedCard,
    logs,
  };

  // 1단계: 최종 목적지 도착 승리 판정
  if (nextNode.winFaction) {
    const reasonMap = {
      SAILOR: '배가 선원 세력의 목적지 [블루워터 베이]에 입항했습니다!',
      PIRATE: '배가 해적 세력의 목적지 [크림슨 코브]에 도착했습니다!',
      CULT: '배가 북쪽 [크라켄의 영역]에 도달했습니다!',
    };
    return {
      ...nextState,
      phase: 'GAME_OVER',
      endedAt: Date.now(),
      winner: nextNode.winFaction,
      winReason: reasonMap[nextNode.winFaction],
      logs: appendLog(
        nextState,
        toneByDir[playedCard.direction],
        reasonMap[nextNode.winFaction]
      ),
    };
  }

  // 2단계: 도착 칸에 미사용 지도 행동이 있다면 먼저 해결
  const hasUnusedMapAction =
    nextNode.action !== 'NONE' &&
    !nextState.usedMapActionNodes.includes(nextNode.id) &&
    getMapActionTargets(nextState).length > 0;

  if (hasUnusedMapAction) {
    return {
      ...nextState,
      phase: 'MAP_ACTION',
      pendingMapAction: nextNode.action,
      usedMapActionNodes: [...nextState.usedMapActionNodes, nextNode.id],
      logs: appendLog(
        nextState,
        'danger',
        `지도 행동 [${MAP_ACTION_LABELS[nextNode.action]}] 발동! 선장이 대상을 지명합니다.`
      ),
    };
  }

  // 3단계: 항해 카드 행동 해결
  return proceedToNavCardAction(nextState, rng);
}

/**
 * 채찍질(FLOGGING) 공개 카드 1장 무작위 추첨
 */
function drawFloggingCardForPlayer(player: Player, rng: () => number): FloggingCard {
  let pool: FloggingCard[];
  if (player.faction === 'SAILOR') {
    pool = ['NOT_PIRATE', 'NOT_CULT'];
  } else if (player.faction === 'PIRATE') {
    pool = ['NOT_SAILOR', 'NOT_CULT'];
  } else {
    pool = ['NOT_SAILOR', 'NOT_PIRATE'];
  }
  return pool[Math.floor(rng() * pool.length)];
}

/**
 * 게임 상태 전이 메인 함수
 */
export function dispatchGameAction(
  state: GameState,
  action: GameAction,
  rng: () => number = Math.random
): EngineResult {
  if (action.type === 'DISMISS_PRIVATE_NOTICE') {
    return {
      ok: true,
      state: {
        ...state,
        privateNotices: state.privateNotices.filter(
          (n) => !(n.id === action.noticeId && n.viewerId === action.playerId)
        ),
      },
    };
  }

  // 0. 대기실(LOBBY) 액션 처리
  if (action.type === 'JOIN_LOBBY') {
    if (state.phase !== 'LOBBY') {
      return { ok: false, error: '이미 시작된 방에는 새로 입장할 수 없습니다.' };
    }
    const cleanName = action.name.trim().slice(0, 12);
    if (!cleanName) {
      return { ok: false, error: '닉네임을 입력해 주세요.' };
    }
    const existing = state.players.find((p) => p.id === action.playerId);
    if (existing) {
      const players = state.players.map((p) =>
        p.id === action.playerId ? { ...p, name: cleanName } : p
      );
      return { ok: true, state: { ...state, players } };
    }
    if (state.players.length >= 11) {
      return { ok: false, error: '정원(최대 11명)이 모두 찼습니다.' };
    }
    if (state.players.some((p) => p.name === cleanName)) {
      return { ok: false, error: '이미 같은 닉네임을 사용 중인 플레이어가 있습니다.' };
    }

    const newPlayer: Player = {
      id: action.playerId,
      name: cleanName,
      isBot: false,
      seatIndex: state.players.length,
      initialFaction: 'SAILOR',
      faction: 'SAILOR',
      guns: 3,
      isAlive: true,
      isMuted: false,
      isOffDuty: false,
      isUnconvertible: false,
      floggingReveal: null,
      navHistoryCount: 0,
      hasSeenRole: false,
    };

    return {
      ok: true,
      state: {
        ...state,
        players: [...state.players, newPlayer],
        logs: appendLog(state, 'info', `[${cleanName}]님이 대기실에 입장했습니다. (${state.players.length + 1}명)`),
      },
    };
  }

  if (action.type === 'LEAVE_LOBBY') {
    if (state.phase !== 'LOBBY') {
      return { ok: false, error: '진행 중인 게임에서는 나갈 수 없습니다.' };
    }
    const leaving = getPlayer(state, action.playerId);
    if (!leaving) return { ok: true, state };
    const remaining = state.players
      .filter((p) => p.id !== action.playerId)
      .map((p, idx) => ({ ...p, seatIndex: idx }));
    return {
      ok: true,
      state: {
        ...state,
        players: remaining,
        logs: appendLog(state, 'info', `[${leaving.name}]님이 대기실에서 나갔습니다. (${remaining.length}명)`),
      },
    };
  }

  if (action.type === 'START_GAME') {
    if (state.phase !== 'LOBBY') {
      return { ok: false, error: '이미 게임이 진행 중입니다.' };
    }
    if (state.players.length < 5 || state.players.length > 11) {
      return {
        ok: false,
        error: `5명에서 11명이 모여야 항해를 시작할 수 있습니다. (현재 ${state.players.length}명)`,
      };
    }
    const started = createInitialGameState({
      playerSpecs: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
      })),
      mapType: action.mapType ?? state.mapType,
      roomCode: state.roomCode,
      createdAt: state.createdAt,
      rng,
    });
    return { ok: true, state: started };
  }

  if (state.phase === 'GAME_OVER') {
    return { ok: false, error: '이미 종료된 게임입니다.' };
  }

  switch (action.type) {
    // 1. 초기 세력 확인
    case 'CONFIRM_ROLE': {
      if (state.phase !== 'ROLE_REVEAL') {
        return { ok: false, error: '현재 세력 확인 단계가 아닙니다.' };
      }
      const target = getPlayer(state, action.playerId);
      if (!target) return { ok: false, error: '존재하지 않는 플레이어입니다.' };

      const players = state.players.map((p) =>
        p.id === action.playerId ? { ...p, hasSeenRole: true } : p
      );
      const allConfirmed = players.every((p) => p.hasSeenRole);

      return {
        ok: true,
        state: {
          ...state,
          players,
          phase: allConfirmed ? 'APPOINT_CREW' : 'ROLE_REVEAL',
          logs: allConfirmed
            ? appendLog(state, 'info', '모든 선원이 세력 확인을 마쳤습니다. 첫 항해 팀을 임명하세요!')
            : state.logs,
        },
      };
    }

    // 2. 선장의 부선장·항해사 임명
    case 'APPOINT_CREW': {
      if (state.phase !== 'APPOINT_CREW') {
        return { ok: false, error: '현재 항해 팀 임명 단계가 아닙니다.' };
      }
      if (action.playerId !== state.captainId) {
        return { ok: false, error: '오직 현재 선장만 부선장과 항해사를 임명할 수 있습니다.' };
      }
      if (action.lieutenantId === action.navigatorId) {
        return { ok: false, error: '부선장과 항해사는 서로 다른 플레이어를 지명해야 합니다.' };
      }
      if (
        action.lieutenantId === state.captainId ||
        action.navigatorId === state.captainId
      ) {
        return { ok: false, error: '선장 본인을 부선장이나 항해사로 임명할 수 없습니다.' };
      }

      const { candidates } = getEligibleCrewCandidates(state);
      const validIds = new Set(candidates.map((c) => c.id));
      if (!validIds.has(action.lieutenantId)) {
        return { ok: false, error: '선택한 부선장은 현재 비번 중이거나 탈락하여 임명할 수 없습니다.' };
      }
      if (!validIds.has(action.navigatorId)) {
        return { ok: false, error: '선택한 항해사는 현재 비번 중이거나 탈락하여 임명할 수 없습니다.' };
      }

      const captain = getPlayer(state, state.captainId)!;
      const lt = getPlayer(state, action.lieutenantId)!;
      const nav = getPlayer(state, action.navigatorId)!;

      return {
        ok: true,
        state: {
          ...state,
          phase: 'MUTINY_VOTE',
          lieutenantId: lt.id,
          navigatorId: nav.id,
          mutinyVotes: {},
          mutinyTieCandidates: [],
          mutinyTieEliminatorId: null,
          logs: appendLog(
            state,
            'info',
            `선장 [${captain.name}]이(가) 부선장 [${lt.name}], 항해사 [${nav.name}]을(를) 임명했습니다. 충성심 검증을 시작합니다.`
          ),
        },
      };
    }

    // 3. 충성심 검증 (반란 투표)
    case 'SUBMIT_MUTINY_VOTE': {
      if (state.phase !== 'MUTINY_VOTE') {
        return { ok: false, error: '현재 충성심 검증 단계가 아닙니다.' };
      }
      if (action.playerId === state.captainId) {
        return { ok: false, error: '선장은 자신에 대한 반란 투표에 참여할 수 없습니다.' };
      }
      const voter = getPlayer(state, action.playerId);
      if (!voter || !voter.isAlive) {
        return { ok: false, error: '생존한 선원만 투표에 참여할 수 있습니다.' };
      }
      if (!Number.isInteger(action.guns) || action.guns < 0 || action.guns > voter.guns) {
        return { ok: false, error: `보유한 총 범위(0~${voter.guns}정) 내에서만 제출할 수 있습니다.` };
      }

      const nextVotes = { ...state.mutinyVotes, [voter.id]: action.guns };
      const requiredVoters = state.players.filter(
        (p) => p.isAlive && p.id !== state.captainId
      );

      if (requiredVoters.some((p) => nextVotes[p.id] === undefined)) {
        return {
          ok: true,
          state: { ...state, mutinyVotes: nextVotes },
        };
      }

      const voteList = requiredVoters.map((p) => ({
        playerId: p.id,
        playerName: p.name,
        guns: nextVotes[p.id] ?? 0,
        isMuted: p.isMuted,
      }));
      const totalGuns = voteList.reduce((acc, v) => acc + v.guns, 0);
      const succeeded = totalGuns >= state.mutinyThreshold;

      // 반란 부결 -> 덱 4장 미만 사전 리셔플 후 선장 카드 선택
      if (!succeeded) {
        const prepared = ensureNavDeckReadyBeforeNavigation(
          state.navDeck,
          state.discardPile,
          rng
        );
        const { drawn, nextDeck, nextDiscard } = drawFromDeck(
          prepared.nextDeck,
          prepared.nextDiscard,
          2,
          rng
        );
        return {
          ok: true,
          state: {
            ...state,
            phase: 'CAPTAIN_DRAW',
            mutinyVotes: {},
            lastMutinyResult: {
              round: state.round,
              threshold: state.mutinyThreshold,
              totalGuns,
              succeeded: false,
              votes: voteList,
              newCaptainId: null,
            },
            navDeck: nextDeck,
            discardPile: nextDiscard,
            pendingDrawCards: drawn,
            logbookCards: [],
            logs: appendLog(
              state,
              'info',
              `반란 부결 (총 ${totalGuns}정 / 기준 ${state.mutinyThreshold}정) — 총이 반환되고 항해를 시작합니다.${prepared.reshuffled ? ' (심해 자동 리셔플)' : ''}`
            ),
          },
        };
      }

      // 반란 성공: 제출된 총 전원 소모
      const playersAfterSpend = state.players.map((p) => {
        const spent = nextVotes[p.id] ?? 0;
        return spent > 0 ? { ...p, guns: Math.max(0, p.guns - spent) } : p;
      });

      const effectiveScores = voteList.map((v) => ({
        playerId: v.playerId,
        effectiveGuns: v.isMuted ? 0 : v.guns,
      }));
      const maxEffective = Math.max(...effectiveScores.map((s) => s.effectiveGuns));
      const topCandidates = effectiveScores
        .filter((s) => {
          const p = getPlayer(state, s.playerId);
          return p && !p.isMuted && s.effectiveGuns === maxEffective;
        })
        .map((s) => s.playerId);

      if (topCandidates.length === 0) {
        return {
          ok: true,
          state: {
            ...state,
            players: playersAfterSpend,
            phase: 'APPOINT_CREW',
            lieutenantId: null,
            navigatorId: null,
            mutinyVotes: {},
            lastMutinyResult: {
              round: state.round,
              threshold: state.mutinyThreshold,
              totalGuns,
              succeeded: true,
              votes: voteList,
              newCaptainId: state.captainId,
            },
            logs: appendLog(
              state,
              'danger',
              `반란 성공 (총 ${totalGuns}정)! 선장이 될 수 있는 후보가 없어 현 선장이 다시 임명합니다.`
            ),
          },
        };
      }

      if (topCandidates.length === 1) {
        const newCaptain = playersAfterSpend.find((p) => p.id === topCandidates[0])!;
        return {
          ok: true,
          state: {
            ...state,
            players: playersAfterSpend,
            phase: 'APPOINT_CREW',
            captainId: newCaptain.id,
            lieutenantId: null,
            navigatorId: null,
            mutinyVotes: {},
            mutinyTieCandidates: [],
            mutinyTieEliminatorId: null,
            lastMutinyResult: {
              round: state.round,
              threshold: state.mutinyThreshold,
              totalGuns,
              succeeded: true,
              votes: voteList,
              newCaptainId: newCaptain.id,
            },
            logs: appendLog(
              state,
              'danger',
              `반란 성공 (총 ${totalGuns}정 / 기준 ${state.mutinyThreshold}정)! [${newCaptain.name}]이(가) 새 선장이 됩니다.`
            ),
          },
        };
      }

      const currentCaptain = getPlayer(state, state.captainId)!;
      return {
        ok: true,
        state: {
          ...state,
          players: playersAfterSpend,
          phase: 'MUTINY_TIEBREAK',
          mutinyVotes: {},
          mutinyTieCandidates: topCandidates,
          mutinyTieEliminatorId: state.captainId,
          lastMutinyResult: {
            round: state.round,
            threshold: state.mutinyThreshold,
            totalGuns,
            succeeded: true,
            votes: voteList,
            newCaptainId: null,
          },
          logs: appendLog(
            state,
            'danger',
            `반란 성공 (총 ${totalGuns}정)! 최다 총 동률(${topCandidates.length}명) — 현 선장 [${currentCaptain.name}]부터 연쇄 탈락 지명을 진행합니다.`
          ),
        },
      };
    }

    // 3-1. 반란 동률 연쇄 탈락 지명
    case 'RESOLVE_MUTINY_TIE': {
      if (state.phase !== 'MUTINY_TIEBREAK' || !state.mutinyTieEliminatorId) {
        return { ok: false, error: '현재 반란 동률 탈락 지명 단계가 아닙니다.' };
      }
      if (action.playerId !== state.mutinyTieEliminatorId) {
        return { ok: false, error: '현재 탈락 지명 권한이 없는 플레이어입니다.' };
      }
      if (!state.mutinyTieCandidates.includes(action.eliminatedPlayerId)) {
        return { ok: false, error: '동률 후보 목록에 있는 플레이어만 탈락 지명할 수 있습니다.' };
      }

      const eliminator = getPlayer(state, state.mutinyTieEliminatorId)!;
      const eliminated = getPlayer(state, action.eliminatedPlayerId)!;
      const remaining = state.mutinyTieCandidates.filter(
        (id) => id !== action.eliminatedPlayerId
      );

      if (remaining.length === 1) {
        const newCaptain = getPlayer(state, remaining[0])!;
        return {
          ok: true,
          state: {
            ...state,
            phase: 'APPOINT_CREW',
            captainId: newCaptain.id,
            lieutenantId: null,
            navigatorId: null,
            mutinyTieCandidates: [],
            mutinyTieEliminatorId: null,
            lastMutinyResult: state.lastMutinyResult
              ? { ...state.lastMutinyResult, newCaptainId: newCaptain.id }
              : null,
            logs: appendLog(
              state,
              'danger',
              `[${eliminator.name}]이(가) [${eliminated.name}]을(를) 제외시켜, 최후의 1인 [${newCaptain.name}]이(가) 새 선장이 되었습니다!`
            ),
          },
        };
      }

      return {
        ok: true,
        state: {
          ...state,
          mutinyTieCandidates: remaining,
          mutinyTieEliminatorId: eliminated.id,
          logs: appendLog(
            state,
            'danger',
            `[${eliminator.name}]이(가) [${eliminated.name}]을(를) 제외했습니다. 이제 [${eliminated.name}]이(가) 남은 ${remaining.length}명 중 1명을 제외합니다.`
          ),
        },
      };
    }

    // 4. 선장 카드 선택
    case 'CAPTAIN_CHOOSE_CARD': {
      if (state.phase !== 'CAPTAIN_DRAW') {
        return { ok: false, error: '현재 선장 카드 선택 단계가 아닙니다.' };
      }
      if (action.playerId !== state.captainId) {
        return { ok: false, error: '오직 선장만 카드를 선택할 수 있습니다.' };
      }
      const chosen = state.pendingDrawCards.find((c) => c.id === action.chosenCardId);
      if (!chosen) {
        return { ok: false, error: '뽑은 카드 목록에 없는 카드입니다.' };
      }
      const discarded = state.pendingDrawCards.filter((c) => c.id !== chosen.id);
      const { drawn, nextDeck, nextDiscard } = drawFromDeck(
        state.navDeck,
        [...state.discardPile, ...discarded],
        2,
        rng
      );

      return {
        ok: true,
        state: {
          ...state,
          phase: 'LIEUTENANT_DRAW',
          navDeck: nextDeck,
          discardPile: nextDiscard,
          pendingDrawCards: drawn,
          logbookCards: [chosen],
          logs: appendLog(
            state,
            'info',
            '선장이 1장의 항해 카드를 항해일지에 넣었습니다. 이제 부선장이 카드를 고릅니다.'
          ),
        },
      };
    }

    // 5. 부선장 카드 선택
    case 'LIEUTENANT_CHOOSE_CARD': {
      if (state.phase !== 'LIEUTENANT_DRAW') {
        return { ok: false, error: '현재 부선장 카드 선택 단계가 아닙니다.' };
      }
      if (action.playerId !== state.lieutenantId) {
        return { ok: false, error: '오직 부선장만 카드를 선택할 수 있습니다.' };
      }
      const chosen = state.pendingDrawCards.find((c) => c.id === action.chosenCardId);
      if (!chosen) {
        return { ok: false, error: '뽑은 카드 목록에 없는 카드입니다.' };
      }
      const discarded = state.pendingDrawCards.filter((c) => c.id !== chosen.id);
      const shuffledLogbook = shuffle([...state.logbookCards, chosen], rng);

      return {
        ok: true,
        state: {
          ...state,
          phase: 'NAVIGATOR_DECIDE',
          discardPile: [...state.discardPile, ...discarded],
          pendingDrawCards: [],
          logbookCards: shuffledLogbook,
          logs: appendLog(
            state,
            'info',
            '부선장이 항해일지에 카드를 넣었습니다. 항해사가 최종 항로를 결정합니다.'
          ),
        },
      };
    }

    // 6-A. 항해사 최종 카드 확정
    case 'NAVIGATOR_CHOOSE_CARD': {
      if (state.phase !== 'NAVIGATOR_DECIDE') {
        return { ok: false, error: '현재 항해사 결정 단계가 아닙니다.' };
      }
      if (action.playerId !== state.navigatorId) {
        return { ok: false, error: '오직 항해사만 최종 항로를 선택할 수 있습니다.' };
      }
      const chosen = state.logbookCards.find((c) => c.id === action.chosenCardId);
      if (!chosen) {
        return { ok: false, error: '전달받은 항해일지에 없는 카드입니다.' };
      }
      const discarded = state.logbookCards.filter((c) => c.id !== chosen.id);
      const clearedState: GameState = {
        ...state,
        discardPile: [...state.discardPile, ...discarded],
        logbookCards: [],
      };
      return {
        ok: true,
        state: resolveShipMove(clearedState, chosen, rng),
      };
    }

    // 6-B. 항해사 명령 거부(투신) -> 공식 긴급 항해
    case 'NAVIGATOR_JUMP_OVERBOARD': {
      if (state.phase !== 'NAVIGATOR_DECIDE') {
        return { ok: false, error: '현재 항해사 결정 단계가 아닙니다.' };
      }
      if (action.playerId !== state.navigatorId) {
        return { ok: false, error: '오직 항해사만 명령 거부를 선언할 수 있습니다.' };
      }
      const nav = getPlayer(state, action.playerId)!;
      const discardAfterJump = [...state.discardPile, ...state.logbookCards];
      const playersAfterJump = state.players.map((p) =>
        p.id === nav.id ? { ...p, isAlive: false } : p
      );

      const stateAfterJump: GameState = {
        ...state,
        players: playersAfterJump,
        navigatorId: null,
        discardPile: discardAfterJump,
        logbookCards: [],
        logs: appendLog(
          state,
          'danger',
          `항해사 [${nav.name}]이(가) 명령을 거부하고 바다로 뛰어내렸습니다! (2장 비공개 폐기 · 즉시 탈락 — 긴급 항해 시작)`
        ),
      };

      const emergencyCandidates = getEmergencyNavigatorCandidates(stateAfterJump);
      if (emergencyCandidates.length > 0) {
        return {
          ok: true,
          state: {
            ...stateAfterJump,
            phase: 'EMERGENCY_NAVIGATOR_PICK',
          },
        };
      }

      const { drawn, nextDeck, nextDiscard } = drawFromDeck(
        stateAfterJump.navDeck,
        stateAfterJump.discardPile,
        1,
        rng
      );
      if (!drawn[0]) return { ok: true, state: finishRound(stateAfterJump) };
      return {
        ok: true,
        state: resolveShipMove(
          { ...stateAfterJump, navDeck: nextDeck, discardPile: nextDiscard },
          drawn[0],
          rng
        ),
      };
    }

    // 6-1. 긴급 항해사 임명
    case 'PICK_EMERGENCY_NAVIGATOR': {
      if (state.phase !== 'EMERGENCY_NAVIGATOR_PICK') {
        return { ok: false, error: '현재 긴급 항해사 임명 단계가 아닙니다.' };
      }
      if (action.playerId !== state.captainId) {
        return { ok: false, error: '오직 선장만 긴급 항해사를 임명할 수 있습니다.' };
      }
      const valid = getEmergencyNavigatorCandidates(state).find(
        (p) => p.id === action.navigatorId
      );
      if (!valid) {
        return { ok: false, error: '선장과 현 부선장을 제외한 생존자 중에서 임명해야 합니다.' };
      }

      const prepared = ensureNavDeckReadyBeforeNavigation(
        state.navDeck,
        state.discardPile,
        rng
      );
      const { drawn, nextDeck, nextDiscard } = drawFromDeck(
        prepared.nextDeck,
        prepared.nextDiscard,
        2,
        rng
      );

      return {
        ok: true,
        state: {
          ...state,
          phase: 'CAPTAIN_DRAW',
          navigatorId: valid.id,
          navDeck: nextDeck,
          discardPile: nextDiscard,
          pendingDrawCards: drawn,
          logbookCards: [],
          logs: appendLog(
            state,
            'danger',
            `[긴급 항해] 선장이 [${valid.name}]을(를) 긴급 항해사로 임명했습니다! (반란 없이 즉시 항해)`
          ),
        },
      };
    }

    // 7. 지도 행동 해결
    case 'RESOLVE_MAP_ACTION': {
      if (state.phase !== 'MAP_ACTION' || !state.pendingMapAction) {
        return { ok: false, error: '현재 해결할 지도 행동이 없습니다.' };
      }
      if (action.playerId !== state.captainId) {
        return { ok: false, error: '오직 선장만 지도 행동 대상을 지명할 수 있습니다.' };
      }
      const validTargets = getMapActionTargets(state);
      const target = validTargets.find((t) => t.id === action.targetPlayerId);
      if (!target) {
        return { ok: false, error: '선장 본인이나 탈락한 플레이어는 지명할 수 없습니다.' };
      }

      const captain = getPlayer(state, state.captainId)!;
      const mapAction = state.pendingMapAction;
      let nextState: GameState = {
        ...state,
        pendingMapAction: null,
      };

      if (mapAction === 'CABIN_SEARCH') {
        const players = state.players.map((p) =>
          p.id === target.id ? { ...p, isUnconvertible: true } : p
        );
        const wasConverted = target.faction !== target.initialFaction;
        nextState = {
          ...nextState,
          players,
          privateNotices: [
            ...nextState.privateNotices,
            {
              id: nextNoticeId(),
              viewerId: captain.id,
              innerTitle: `선실 수색 결과: ${target.name}`,
              description: wasConverted
                ? `${target.name}의 주머니와 촉수 신호를 확인했습니다. 이미 광신도로 개종된 상태입니다.`
                : `${target.name}의 주머니를 비밀리에 확인했습니다.`,
              inspectedPlayers: [
                {
                  playerId: target.id,
                  playerName: target.name,
                  faction: target.faction,
                  initialFaction: target.initialFaction,
                },
              ],
            },
          ],
          logs: appendLog(
            nextState,
            'info',
            `[선실 수색] 선장 [${captain.name}]이(가) [${target.name}]의 선실을 수색했습니다. (개종 불가)`
          ),
        };
      } else if (mapAction === 'FLOGGING') {
        const revealedCard = drawFloggingCardForPlayer(target, rng);
        const players = state.players.map((p) =>
          p.id === target.id
            ? { ...p, floggingReveal: revealedCard, isUnconvertible: true }
            : p
        );
        nextState = {
          ...nextState,
          players,
          logs: appendLog(
            nextState,
            'info',
            `[채찍질] [${target.name}] 공개 결과: "${FLOGGING_LABELS[revealedCard]}" (개종 불가)`
          ),
        };
      } else if (mapAction === 'OFF_WITH_TONGUE') {
        const players = state.players.map((p) =>
          p.id === target.id ? { ...p, isMuted: true } : p
        );
        nextState = {
          ...nextState,
          players,
          logs: appendLog(
            nextState,
            'danger',
            `[혀 자르기] [${target.name}]이(가) 침묵 상태가 되었습니다. (선장 선출·만취 승계 제외)`
          ),
        };
      } else if (mapAction === 'FEED_THE_KRAKEN') {
        const players = state.players.map((p) =>
          p.id === target.id ? { ...p, isAlive: false } : p
        );
        if (target.faction === 'CULT_LEADER') {
          const reason = `크라켄의 제물로 바쳐진 [${target.name}]이(가) 광신도 우두머리였습니다! 광신도 세력의 즉각 승리!`;
          return {
            ok: true,
            state: {
              ...nextState,
              players,
              phase: 'GAME_OVER',
              endedAt: Date.now(),
              winner: 'CULT',
              winReason: reason,
              logs: appendLog(nextState, 'cult', reason),
            },
          };
        }
        nextState = {
          ...nextState,
          players,
          logs: appendLog(
            nextState,
            'danger',
            `[크라켄에게 제물 바치기] [${target.name}]이(가) 제물로 바쳐져 탈락했습니다. (광신도 우두머리가 아니었습니다)`
          ),
        };
      }

      return {
        ok: true,
        state: proceedToNavCardAction(nextState, rng),
      };
    }

    // 8-A. 인어 / 망원경 대상 지명
    case 'PICK_NAV_ACTION_TARGET': {
      if (
        state.phase !== 'NAV_CARD_ACTION' ||
        (state.navActionSubPhase !== 'MERMAID_PICK_PLAYER' &&
          state.navActionSubPhase !== 'TELESCOPE_PICK_PLAYER')
      ) {
        return { ok: false, error: '현재 항해 카드 대상 지명 단계가 아닙니다.' };
      }
      if (action.playerId !== state.captainId) {
        return { ok: false, error: '오직 선장만 대상을 지명할 수 있습니다.' };
      }
      const target = getMapActionTargets(state).find(
        (t) => t.id === action.targetPlayerId
      );
      if (!target) {
        return { ok: false, error: '유효한 생존 선원(선장 제외)을 선택해야 합니다.' };
      }

      if (state.navActionSubPhase === 'MERMAID_PICK_PLAYER') {
        const recentThree = shuffle(state.discardPile.slice(-3), rng);
        return {
          ok: true,
          state: {
            ...state,
            navActionSubPhase: 'MERMAID_VIEW_CARDS',
            navActionActorId: target.id,
            mermaidCards: recentThree,
            logs: appendLog(
              state,
              'pirate',
              `[인어] [${target.name}]이(가) 최근 버려진 항해 카드 ${recentThree.length}장을 비밀리에 확인합니다.`
            ),
          },
        };
      }

      const topCard = state.navDeck[0] ?? null;
      if (!topCard) {
        return { ok: true, state: finishRound(state) };
      }
      return {
        ok: true,
        state: {
          ...state,
          navActionSubPhase: 'TELESCOPE_DECIDE',
          navActionActorId: target.id,
          telescopeCard: topCard,
          logs: appendLog(
            state,
            'pirate',
            `[망원경] [${target.name}]이(가) 항해 덱 맨 위 카드를 비밀리에 확인합니다.`
          ),
        },
      };
    }

    // 8-B. 인어 열람 완료
    case 'CONFIRM_MERMAID_VIEW': {
      if (
        state.phase !== 'NAV_CARD_ACTION' ||
        state.navActionSubPhase !== 'MERMAID_VIEW_CARDS'
      ) {
        return { ok: false, error: '현재 인어 열람 단계가 아닙니다.' };
      }
      if (action.playerId !== state.navActionActorId) {
        return { ok: false, error: '지명된 플레이어만 완료할 수 있습니다.' };
      }
      return { ok: true, state: finishRound(state) };
    }

    // 8-C. 망원경 결정
    case 'RESOLVE_TELESCOPE': {
      if (
        state.phase !== 'NAV_CARD_ACTION' ||
        state.navActionSubPhase !== 'TELESCOPE_DECIDE'
      ) {
        return { ok: false, error: '현재 망원경 결정 단계가 아닙니다.' };
      }
      if (action.playerId !== state.navActionActorId) {
        return { ok: false, error: '지명된 플레이어만 결정할 수 있습니다.' };
      }

      const actor = getPlayer(state, action.playerId)!;
      if (action.decision === 'DISCARD' && state.navDeck.length > 0) {
        const [top, ...rest] = state.navDeck;
        return {
          ok: true,
          state: finishRound({
            ...state,
            navDeck: rest,
            discardPile: [...state.discardPile, top],
            logs: appendLog(
              state,
              'pirate',
              `[망원경] [${actor.name}]이(가) 덱 맨 위 카드를 심해로 버렸습니다.`
            ),
          }),
        };
      }

      return {
        ok: true,
        state: finishRound({
          ...state,
          logs: appendLog(
            state,
            'pirate',
            `[망원경] [${actor.name}]이(가) 덱 맨 위 카드를 그대로 유지했습니다.`
          ),
        }),
      };
    }

    // 9-A. 광신도 개종 의식 (완벽한 비밀 유지: 개종 알림 바깥 비노출 + 우두머리 비공개 + 원래 세력 유지!)
    case 'RESOLVE_CULT_CONVERSION': {
      if (state.phase !== 'CULT_RITUAL' || state.activeCultRitual !== 'CONVERSION') {
        return { ok: false, error: '현재 광신도 개종 의식 단계가 아닙니다.' };
      }
      const cultLeader = state.players.find((p) => p.faction === 'CULT_LEADER');
      if (!cultLeader || action.playerId !== cultLeader.id) {
        return { ok: false, error: '오직 광신도 우두머리만 개종 대상을 지정할 수 있습니다.' };
      }

      const eligible = getConvertibleTargets(state);
      if (action.targetPlayerId === null) {
        if (eligible.length > 0) {
          return { ok: false, error: '개종 가능한 대상이 있으므로 1명을 선택해야 합니다.' };
        }
        return {
          ok: true,
          state: finishRound({
            ...state,
            logs: appendLog(
              state,
              'cult',
              '개종 가능한 대상이 없어 광신도 개종 의식이 종료되었습니다.'
            ),
          }),
        };
      }

      const target = eligible.find((p) => p.id === action.targetPlayerId);
      if (!target) {
        return {
          ok: false,
          error: '선실 수색·채찍질을 당한 플레이어이거나 우두머리 본인이어서 개종할 수 없습니다.',
        };
      }

      // 원래 세력(initialFaction)은 그대로 보존하고, 현재 세력(faction)만 CULTIST로 비밀 변경!
      // 개종 대상자에게만 별도 팝업/배너를 띄우지 않고, 교주 이름도 절대 기록하지 않습니다.
      const players = state.players.map((p) =>
        p.id === target.id ? { ...p, faction: 'CULTIST' as const } : p
      );

      return {
        ok: true,
        state: finishRound({
          ...state,
          players,
          cultConversionCount: state.cultConversionCount + 1,
          logs: appendLog(
            state,
            'cult',
            '광신도 개종 의식이 끝났습니다. 모든 선원은 [내 세력 확인]에서 변경 여부를 몰래 확인해 주세요.'
          ),
        }),
      };
    }

    // 9-B. 광신도의 총 보관함 (총 3정 분배)
    case 'RESOLVE_CULT_GUN_STASH': {
      if (state.phase !== 'CULT_RITUAL' || state.activeCultRitual !== 'GUN_STASH') {
        return { ok: false, error: '현재 광신도의 총 보관함 단계가 아닙니다.' };
      }
      const cultLeader = state.players.find((p) => p.faction === 'CULT_LEADER');
      if (!cultLeader || action.playerId !== cultLeader.id) {
        return { ok: false, error: '오직 광신도 우두머리만 총을 분배할 수 있습니다.' };
      }

      let totalDistributed = 0;
      let recipientCount = 0;
      for (const [pid, amount] of Object.entries(action.distribution)) {
        const p = getPlayer(state, pid);
        if (!p || !p.isAlive || !Number.isInteger(amount) || amount < 0) {
          return { ok: false, error: '유효하지 않은 총 분배입니다.' };
        }
        if (amount > 0) recipientCount += 1;
        totalDistributed += amount;
      }
      if (totalDistributed !== 3) {
        return {
          ok: false,
          error: `총은 정확히 3정을 분배해야 합니다. (현재 ${totalDistributed}정)`,
        };
      }
      if (recipientCount > 3) {
        return { ok: false, error: '최대 3명까지만 분배할 수 있습니다.' };
      }

      const players = state.players.map((p) => {
        const bonus = action.distribution[p.id] ?? 0;
        return bonus > 0 ? { ...p, guns: p.guns + bonus } : p;
      });

      return {
        ok: true,
        state: finishRound({
          ...state,
          players,
          logs: appendLog(
            state,
            'cult',
            '광신도의 총 보관함이 열렸습니다! 총 3정이 선원들에게 분배되었습니다.'
          ),
        }),
      };
    }

    // 9-C. 광신도 선실 수색
    case 'CONFIRM_CULT_CABIN_SEARCH': {
      if (
        state.phase !== 'CULT_RITUAL' ||
        state.activeCultRitual !== 'CULT_CABIN_SEARCH'
      ) {
        return { ok: false, error: '현재 광신도 선실 수색 단계가 아닙니다.' };
      }
      const cultLeader = state.players.find((p) => p.faction === 'CULT_LEADER');
      if (!cultLeader || action.playerId !== cultLeader.id) {
        return { ok: false, error: '오직 광신도 우두머리만 확인을 완료할 수 있습니다.' };
      }

      return {
        ok: true,
        state: finishRound({
          ...state,
          logs: appendLog(
            state,
            'cult',
            '광신도 우두머리가 이번 항해 팀(선장·부선장·항해사)의 세력을 모두 확인했습니다.'
          ),
        }),
      };
    }

    default:
      return { ok: false, error: '알 수 없는 게임 액션입니다.' };
  }
}
