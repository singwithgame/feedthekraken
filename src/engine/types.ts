/**
 * 피드 더 크라켄(Feed the Kraken) 핵심 데이터 타입 정의
 * 공식 한국어 설명서(팝콘게임즈/Funtails) 기준 100% 일치 모델입니다.
 */

/** 플레이어 세력 (선원 / 해적 / 광신도 우두머리 / 광신도) */
export type Faction = 'SAILOR' | 'PIRATE' | 'CULT_LEADER' | 'CULTIST';

/** 최종 승리 세력 */
export type WinnerFaction = 'SAILOR' | 'PIRATE' | 'CULT';

/** 해역 지도 종류 (짧은 여정: 19장 덱 / 긴 여정: 23장 덱) */
export type MapType = 'QUICK' | 'LONG';

/** 항해 방향 (서=크림슨 코브 빨강, 북=크라켄 노랑, 동=블루워터 베이 파랑) */
export type Direction = 'WEST' | 'NORTH' | 'EAST';

/** 해역 칸에 배치된 지도 행동 종류 */
export type MapActionType =
  | 'NONE'
  | 'CABIN_SEARCH'     // 선실 수색: 선장이 1명의 주머니 비밀 확인 (개종 시 촉수 신호 포함, 영구 개종 불가)
  | 'FLOGGING'         // 채찍질: 대상이 "아닌" 세력 카드 1장 공개 (대상은 영구 개종 불가)
  | 'OFF_WITH_TONGUE'  // 혀 자르기: 대상 침묵 (반란 총합 기여 가능 / 선장 선출 및 만취 선장 승계 불가)
  | 'FEED_THE_KRAKEN'; // 크라켄에게 제물 바치기: 1명 희생 (광신도 우두머리 희생 시 즉시 광신도 승리!)

/** 항해 카드에 인쇄된 특수 행동 아이콘 (공식 23장 모두 특수 아이콘 보유) */
export type NavCardActionType =
  | 'NONE'
  | 'DRUNK'         // 만취: 선장 실각 -> 혀 잘리지 않은 생존자 중 이력 최소 시계 방향 다음 선원에게 이양
  | 'DISARMED'      // 무장 해제: 항해사 총 1정 반납
  | 'ARMED'         // 무장 완료(긴 여정 전용): 항해사 총 1정 획득
  | 'MERMAID'       // 인어: 선장이 지명한 1명이 최근 버려진 항해 카드 3장(셔플) 비밀 열람
  | 'TELESCOPE'     // 망원경: 선장이 지명한 1명이 덱 맨 위 1장을 보고 유지 또는 폐기 결정
  | 'CULT_UPRISING';// 광신도 집회: 광신도 의식 카드 1장 발동

/** 광신도 의식 카드 5장 (개종 3, 총 보관함 1, 광신도 선실 수색 1) */
export type CultRitualType =
  | 'CONVERSION'        // 광신도로 개종시키기: 개종 가능한 생존자 1명 비밀 개종
  | 'GUN_STASH'         // 광신도의 총 보관함: 우두머리가 총 3정을 원하는 생존자들에게 분배
  | 'CULT_CABIN_SEARCH';// 광신도 선실 수색: 우두머리가 이번 항해 팀(선장·부선장·항해사) 세력 열람

/** 채찍질 공개 카드 ("나는 아니야...") */
export type FloggingCard = 'NOT_SAILOR' | 'NOT_PIRATE' | 'NOT_CULT';

/** 항해 카드 1장 데이터 */
export interface NavigationCard {
  id: string;
  direction: Direction;
  action: NavCardActionType;
}

/** 해역 지도의 각 칸(노드) 정의 — 실물 보드 육각형 격자 1:1 좌표 */
export interface MapNode {
  id: string;
  label: string;
  /** 육각 격자 열 (-3 ~ +3, 중앙=0) */
  col: number;
  /** 육각 격자 행 (남쪽 출항지=0, 북쪽으로 갈수록 증가) */
  row: number;
  x: number;
  y: number;
  action: MapActionType;
  /** 긴 여정 보급로 기준 남쪽/북쪽 해역 구분 */
  zone: 'SOUTH' | 'NORTH';
  winFaction?: WinnerFaction;
  next: {
    WEST: string | null;
    NORTH: string | null;
    EAST: string | null;
  };
}

/** 해역 지도 전체 정의 */
export interface SeaMap {
  type: MapType;
  name: string;
  description: string;
  startNodeId: string;
  /** 중앙 섬 장애물이 가로막는 위치 SVG 좌표 */
  islandPosition: { x: number; y: number };
  /** 보급로(긴 여정 전용) 유무 */
  hasSupplyLine: boolean;
  /** 육각형 반지름 (SVG 렌더링용) */
  hexRadius: number;
  nodes: Record<string, MapNode>;
}

/** 플레이어 개별 상태 */
export interface Player {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;
  /** 게임 시작 시 주머니에 들어 있던 원래 세력 (개종 후에도 보존됨) */
  initialFaction: Faction;
  /** 현재 세력 (광신도로 개종되면 CULTIST로 변경됨) */
  faction: Faction;
  /** 현재 보유 중인 총 개수 */
  guns: number;
  /** 생존 여부 (항해사 명령 거부 투신 또는 크라켄 제물로 탈락 시 false) */
  isAlive: boolean;
  /** 혀 잘림 상태 (반란 총합 기여 가능 / 새 선장 집계 0정 / 만취 선장 승계 제외) */
  isMuted: boolean;
  /** 비번 상태 (다음 라운드 부선장/항해사 임명 차단, 단 긴급 항해와 반란 선장은 예외) */
  isOffDuty: boolean;
  /** 개종 불가 면역 플래그 (선실 수색 또는 채찍질을 당하면 영구 true) */
  isUnconvertible: boolean;
  /** 채찍질로 공개된 세력 배제 카드 */
  floggingReveal: FloggingCard | null;
  /** 선장으로서 공개한 항해 카드 수(이력 — 만취 시 다음 선장 계산 기준) */
  navHistoryCount: number;
  /** 초기 세력 확인 완료 여부 */
  hasSeenRole: boolean;
}

/** 게임 진행 상태 머신(FSM) 단계 */
export type GamePhase =
  | 'LOBBY'                    // 0. 어드민 방 개설 후 6자리 코드로 5~11명 대기
  | 'ROLE_REVEAL'              // 1. 초기 세력 확인 및 해적 비밀 모임
  | 'APPOINT_CREW'             // 2. 선장이 부선장 및 항해사 임명
  | 'MUTINY_VOTE'              // 3. 충성심 검증 (선장 외 생존자 전원 총 비밀 제출, 총 보유량 비공개)
  | 'MUTINY_TIEBREAK'          // 3-1. 반란 동률 시 연쇄 탈락 지명 (현 선장 -> 직전 탈락자 순)
  | 'CAPTAIN_DRAW'             // 4. 선장이 2장 중 1장 선택 (1장 심해 폐기)
  | 'LIEUTENANT_DRAW'          // 5. 부선장이 2장 중 1장 선택 (1장 심해 폐기)
  | 'NAVIGATOR_DECIDE'         // 6. 항해사가 섞인 2장 중 최종 1장 선택 또는 명령 거부(투신)
  | 'EMERGENCY_NAVIGATOR_PICK' // 6-1. 항해사 투신 시 선장이 긴급 항해사 지명 (비번 허용 · 반란 없음)
  | 'MAP_ACTION'               // 7. 도착 칸 지도 행동 해결 (수색/채찍질/혀자르기/제물)
  | 'NAV_CARD_ACTION'          // 8. 항해 카드 행동 해결 (인어/망원경 대상 지정 및 확인)
  | 'CULT_RITUAL'              // 9. 광신도 의식 해결 (개종/총 보관함/광신도 선실 수색)
  | 'GAME_OVER';               // 10. 게임 종료 및 전체 세력 공개

/** 항해 카드 행동 세부 단계 */
export type NavActionSubPhase =
  | 'MERMAID_PICK_PLAYER'
  | 'MERMAID_VIEW_CARDS'
  | 'TELESCOPE_PICK_PLAYER'
  | 'TELESCOPE_DECIDE';

/** 개인 비밀 열람 데이터 (바깥 라벨은 항상 중립, 쉴드 안에서만 상세 노출) */
export interface PrivateNotice {
  id: string;
  viewerId: string;
  /** 쉴드를 열었을 때 내부에 표시되는 제목 */
  innerTitle: string;
  description: string;
  cards?: NavigationCard[];
  inspectedPlayers?: Array<{
    playerId: string;
    playerName: string;
    faction: Faction;
    initialFaction?: Faction;
  }>;
}

/** 공개 항해 일지 항목 */
export interface GameLogEntry {
  id: string;
  round: number;
  tone: 'info' | 'sailor' | 'pirate' | 'cult' | 'danger';
  message: string;
}

/** 직전 반란 투표 공개 결과 */
export interface MutinyResultSummary {
  round: number;
  threshold: number;
  totalGuns: number;
  succeeded: boolean;
  votes: Array<{
    playerId: string;
    playerName: string;
    guns: number;
    isMuted: boolean;
  }>;
  newCaptainId: string | null;
}

/** 어드민 과거 기록 저장용 완료 게임 요약 */
export interface GameHistoryRecord {
  id: string;
  roomCode: string;
  mapType: MapType;
  playerCount: number;
  rounds: number;
  winner: WinnerFaction;
  winReason: string;
  createdAt: number;
  endedAt: number;
  /** 최종 항로 리플레이 지도용 경로 및 사용된 지도 행동 칸 */
  shipPath: string[];
  usedMapActionNodes: string[];
  players: Array<{
    id: string;
    name: string;
    initialFaction: Faction;
    finalFaction: Faction;
    isAlive: boolean;
    navHistoryCount: number;
  }>;
  logs: GameLogEntry[];
}

/** 전체 게임 상태 스냅샷 */
export interface GameState {
  /** 6자리 숫자 방 코드 (예: "482910") */
  roomCode: string;
  createdAt: number;
  endedAt: number | null;
  mapType: MapType;
  phase: GamePhase;
  round: number;
  players: Player[];
  /** 현재 배가 위치한 맵 노드 ID */
  shipNodeId: string;
  /** 지금까지 배가 지나온 노드 ID 기록 */
  shipPath: string[];
  /** 이미 발동되어 소모된 지도 행동 노드 ID 목록 */
  usedMapActionNodes: string[];
  /** 긴 여정 보급로 통과 여부 (통과 시 총 3정 미만 전원 3정으로 보충) */
  supplyLineCrossed: boolean;
  /** 진행된 광신도 개종 의식 횟수 (비밀 변경 여부 확인 안내용 중립 카운터) */
  cultConversionCount: number;

  /** 현재 항해 지도부 */
  captainId: string;
  lieutenantId: string | null;
  navigatorId: string | null;

  /** 인원별 반란 성공 기준 총 개수 (5~7인: 3 / 8~9인: 4 / 10~11인: 5) */
  mutinyThreshold: number;
  /** 인원별 비번 팻말 개수 (5~6인: 1 / 7~8인: 2 / 9~11인: 3) */
  offDutySignsCount: number;
  /** 현재 진행 중인 반란 투표 비밀 제출 맵 (playerId -> 제출 총 개수) */
  mutinyVotes: Record<string, number>;
  /** 반란 동률 시 아직 살아남은 후보자 ID 목록 */
  mutinyTieCandidates: string[];
  /** 반란 동률 연쇄 탈락에서 지금 탈락자를 지명할 권한을 가진 플레이어 ID */
  mutinyTieEliminatorId: string | null;
  /** 직전 반란 공개 요약 */
  lastMutinyResult: MutinyResultSummary | null;

  /** 항해 카드 덱 / 버린 카드 더미(심해) */
  navDeck: NavigationCard[];
  discardPile: NavigationCard[];
  /** 현재 선장 또는 부선장이 뽑아 손에 든 2장 (비밀) */
  pendingDrawCards: NavigationCard[];
  /** 선장·부선장이 1장씩 넣어 항해사에게 전달할 항해일지 카드 (최대 2장) */
  logbookCards: NavigationCard[];
  /** 이번 라운드 최종 확정되어 실행 중인 항해 카드 */
  activeNavCard: NavigationCard | null;

  /** 현재 해결 중인 지도 행동 */
  pendingMapAction: MapActionType | null;
  /** 현재 해결 중인 항해 카드 세부 단계 및 지명된 플레이어 */
  navActionSubPhase: NavActionSubPhase | null;
  navActionActorId: string | null;
  /** 망원경으로 확인 중인 덱 맨 위 카드 */
  telescopeCard: NavigationCard | null;
  /** 인어로 확인 중인 최근 버림패 최대 3장 */
  mermaidCards: NavigationCard[];

  /** 광신도 의식 카드 덱 및 현재 발동된 의식 */
  cultRitualDeck: CultRitualType[];
  activeCultRitual: CultRitualType | null;

  /** 특정 플레이어에게만 보여주는 개인 비밀 알림 (선실 수색 등 — 쉴드 밖 중립 표시) */
  privateNotices: PrivateNotice[];

  /** 승리 정보 (GAME_OVER 단계에서만 채워짐) */
  winner: WinnerFaction | null;
  winReason: string | null;

  /** 공개 항해 일지 */
  logs: GameLogEntry[];
}

/** 게임 엔진으로 전달되는 모든 플레이어/어드민 액션 유니온 */
export type GameAction =
  | { type: 'JOIN_LOBBY'; playerId: string; name: string }
  | { type: 'LEAVE_LOBBY'; playerId: string }
  | { type: 'START_GAME'; mapType?: MapType }
  | { type: 'CONFIRM_ROLE'; playerId: string }
  | { type: 'APPOINT_CREW'; playerId: string; lieutenantId: string; navigatorId: string }
  | { type: 'SUBMIT_MUTINY_VOTE'; playerId: string; guns: number }
  | { type: 'RESOLVE_MUTINY_TIE'; playerId: string; eliminatedPlayerId: string }
  | { type: 'CAPTAIN_CHOOSE_CARD'; playerId: string; chosenCardId: string }
  | { type: 'LIEUTENANT_CHOOSE_CARD'; playerId: string; chosenCardId: string }
  | { type: 'NAVIGATOR_CHOOSE_CARD'; playerId: string; chosenCardId: string }
  | { type: 'NAVIGATOR_JUMP_OVERBOARD'; playerId: string }
  | { type: 'PICK_EMERGENCY_NAVIGATOR'; playerId: string; navigatorId: string }
  | { type: 'RESOLVE_MAP_ACTION'; playerId: string; targetPlayerId: string }
  | { type: 'PICK_NAV_ACTION_TARGET'; playerId: string; targetPlayerId: string }
  | { type: 'CONFIRM_MERMAID_VIEW'; playerId: string }
  | { type: 'RESOLVE_TELESCOPE'; playerId: string; decision: 'KEEP' | 'DISCARD' }
  | { type: 'RESOLVE_CULT_CONVERSION'; playerId: string; targetPlayerId: string | null }
  | { type: 'RESOLVE_CULT_GUN_STASH'; playerId: string; distribution: Record<string, number> }
  | { type: 'CONFIRM_CULT_CABIN_SEARCH'; playerId: string }
  | { type: 'DISMISS_PRIVATE_NOTICE'; playerId: string; noticeId: string };

/** 규칙 엔진 실행 결과 */
export type EngineResult =
  | { ok: true; state: GameState }
  | { ok: false; error: string };
