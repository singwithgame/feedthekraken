import { MapActionType, MapNode, MapType, SeaMap, WinnerFaction } from './types';

/**
 * 피드 더 크라켄 실물 보드판 1:1 육각 해역 지도 (짧은 여정 / 긴 여정)
 * 공식 한국어 설명서 4~5쪽(짧은 여정) 및 6~7쪽(긴 여정) 실물 보드 도안과
 * 모든 육각형 칸, 중앙 섬 장애물, 빨강/노랑/파랑 화살표, 맵 액션 아이콘, 보급로가 100% 동일합니다.
 *
 * - 서쪽(WEST, 빨강): 크림슨 코브 (Crimson Cove — 해적 승리)
 * - 북쪽(NORTH, 노랑): 크라켄의 영역 (광신도 승리)
 * - 동쪽(EAST, 파랑): 블루워터 베이 (Bluewater Bay — 선원 승리)
 */

interface HexSpec {
  id: string;
  label: string;
  col: number;
  row: number;
  action?: MapActionType;
  zone?: 'SOUTH' | 'NORTH';
  winFaction?: WinnerFaction;
  /** 승리 구역 등 육각 격자 밖 커스텀 좌표 오버라이드 */
  customXY?: { x: number; y: number };
  next: {
    WEST: string | null;
    NORTH: string | null;
    EAST: string | null;
  };
}

/**
 * 평평한 상단(Flat-top) 육각형 격자 좌표 -> SVG (x, y) 변환
 * 인접 열 중심 거리 = 1.5 * R, 인접 반행(row 1단위) 높이 = (sqrt(3)/2) * R
 */
function buildNodesFromHexSpecs(
  specs: HexSpec[],
  hexRadius: number,
  centerX: number,
  baseY: number
): Record<string, MapNode> {
  const dx = 1.5 * hexRadius;
  const dy = (Math.sqrt(3) / 2) * hexRadius;
  const nodes: Record<string, MapNode> = {};

  for (const s of specs) {
    const x = s.customXY ? s.customXY.x : Math.round((centerX + s.col * dx) * 10) / 10;
    const y = s.customXY ? s.customXY.y : Math.round((baseY - s.row * dy) * 10) / 10;
    nodes[s.id] = {
      id: s.id,
      label: s.label,
      col: s.col,
      row: s.row,
      x,
      y,
      action: s.action ?? 'NONE',
      zone: s.zone ?? 'SOUTH',
      winFaction: s.winFaction,
      next: s.next,
    };
  }
  return nodes;
}

/**
 * 1. 짧은 여정 (Quick Journey — 공식 설명서 4~5쪽 실물 보드 1:1)
 * - 맵 액션 토큰: 선실 수색 3개 (`q_m1_3`, `q_1_3`, `q_m2_4`), 크라켄에게 제물 바치기 2개 (`q_m1_7`, `q_1_7`)
 * - 중앙 섬: `(0, 2)`와 `(0, 4)` 사이 가로 경계 차단 -> `(0, 2)`에서 북쪽(노랑)은 `(-1, 3)`으로 이동
 * - 보급로 없음
 */
function buildQuickMap(): SeaMap {
  const R = 30;
  const cx = 210;
  const baseY = 308;
  const dy = (Math.sqrt(3) / 2) * R;

  const specs: HexSpec[] = [
    // Row 0: 출항지 (크랩 아일랜드)
    {
      id: 'q_0_0',
      label: '출항지 (크랩 아일랜드)',
      col: 0,
      row: 0,
      next: { WEST: 'q_m1_1', NORTH: 'q_0_2', EAST: 'q_1_1' },
    },

    // Row 1
    {
      id: 'q_m1_1',
      label: '남서 연안',
      col: -1,
      row: 1,
      next: { WEST: 'q_m2_2', NORTH: 'q_m1_3', EAST: 'q_0_2' },
    },
    {
      id: 'q_1_1',
      label: '남동 연안',
      col: 1,
      row: 1,
      next: { WEST: 'q_0_2', NORTH: 'q_1_3', EAST: 'q_2_2' },
    },

    // Row 2
    {
      id: 'q_m2_2',
      label: '서부 해류',
      col: -2,
      row: 2,
      next: { WEST: 'q_m2_4', NORTH: 'q_m2_4', EAST: 'q_m1_3' },
    },
    {
      id: 'q_0_2',
      label: '섬 남쪽 해협',
      col: 0,
      row: 2,
      // 중앙 섬이 직진(N)을 막아 빨강·노랑 모두 (-1, 3)으로 이동
      next: { WEST: 'q_m1_3', NORTH: 'q_m1_3', EAST: 'q_1_3' },
    },
    {
      id: 'q_2_2',
      label: '동부 해류',
      col: 2,
      row: 2,
      next: { WEST: 'q_1_3', NORTH: 'q_2_4', EAST: 'q_2_4' },
    },

    // Row 3 (선실 수색 #1, #2)
    {
      id: 'q_m1_3',
      label: '선실 수색 (서)',
      col: -1,
      row: 3,
      action: 'CABIN_SEARCH',
      next: { WEST: 'q_m2_4', NORTH: 'q_m1_5', EAST: 'q_0_4' },
    },
    {
      id: 'q_1_3',
      label: '선실 수색 (동)',
      col: 1,
      row: 3,
      action: 'CABIN_SEARCH',
      next: { WEST: 'q_0_4', NORTH: 'q_1_5', EAST: 'q_2_4' },
    },

    // Row 4 (서쪽 끝만 선실 수색 #3 — 공식 비대칭 배치)
    {
      id: 'q_m2_4',
      label: '선실 수색 (외해)',
      col: -2,
      row: 4,
      action: 'CABIN_SEARCH',
      next: { WEST: 'q_m3_5', NORTH: 'q_m2_6', EAST: 'q_m1_5' },
    },
    {
      id: 'q_0_4',
      label: '섬 북쪽 해협',
      col: 0,
      row: 4,
      next: { WEST: 'q_m1_5', NORTH: 'q_0_6', EAST: 'q_1_5' },
    },
    {
      id: 'q_2_4',
      label: '동부 외해',
      col: 2,
      row: 4,
      next: { WEST: 'q_1_5', NORTH: 'q_2_6', EAST: 'q_3_5' },
    },

    // Row 5
    {
      id: 'q_m3_5',
      label: '서쪽 끝 해역',
      col: -3,
      row: 5,
      next: { WEST: 'q_win_pirate', NORTH: 'q_m2_6', EAST: 'q_m2_6' },
    },
    {
      id: 'q_m1_5',
      label: '안개 바다 (서)',
      col: -1,
      row: 5,
      next: { WEST: 'q_m2_6', NORTH: 'q_m1_7', EAST: 'q_0_6' },
    },
    {
      id: 'q_1_5',
      label: '안개 바다 (동)',
      col: 1,
      row: 5,
      next: { WEST: 'q_0_6', NORTH: 'q_1_7', EAST: 'q_2_6' },
    },
    {
      id: 'q_3_5',
      label: '동쪽 끝 해역',
      col: 3,
      row: 5,
      next: { WEST: 'q_2_6', NORTH: 'q_2_6', EAST: 'q_win_sailor' },
    },

    // Row 6
    {
      id: 'q_m2_6',
      label: '크림슨 코브 외해',
      col: -2,
      row: 6,
      next: { WEST: 'q_win_pirate', NORTH: 'q_m1_7', EAST: 'q_m1_7' },
    },
    {
      id: 'q_0_6',
      label: '중앙 심해',
      col: 0,
      row: 6,
      next: { WEST: 'q_m1_7', NORTH: 'q_0_8', EAST: 'q_1_7' },
    },
    {
      id: 'q_2_6',
      label: '블루워터 베이 외해',
      col: 2,
      row: 6,
      next: { WEST: 'q_1_7', NORTH: 'q_1_7', EAST: 'q_win_sailor' },
    },

    // Row 7 (크라켄에게 제물 바치기 #1, #2)
    {
      id: 'q_m1_7',
      label: '크라켄 제물 (서)',
      col: -1,
      row: 7,
      action: 'FEED_THE_KRAKEN',
      // 실물 보드: NW(빨강) 및 N(노랑) 모두 크림슨 코브 입항, NE(파랑)만 중앙 (0, 8)
      next: { WEST: 'q_win_pirate', NORTH: 'q_win_pirate', EAST: 'q_0_8' },
    },
    {
      id: 'q_1_7',
      label: '크라켄 제물 (동)',
      col: 1,
      row: 7,
      action: 'FEED_THE_KRAKEN',
      // 실물 보드: NE(파랑) 및 N(노랑) 모두 블루워터 베이 입항, NW(빨강)만 중앙 (0, 8)
      next: { WEST: 'q_0_8', NORTH: 'q_win_sailor', EAST: 'q_win_sailor' },
    },

    // Row 8 (최종 삼거리)
    {
      id: 'q_0_8',
      label: '크라켄 관문',
      col: 0,
      row: 8,
      next: { WEST: 'q_win_pirate', NORTH: 'q_win_cult', EAST: 'q_win_sailor' },
    },

    // 최종 승리 구역 3곳
    {
      id: 'q_win_pirate',
      label: '크림슨 코브',
      col: -2,
      row: 8,
      winFaction: 'PIRATE',
      customXY: { x: 96, y: 74 },
      next: { WEST: null, NORTH: null, EAST: null },
    },
    {
      id: 'q_win_cult',
      label: '크라켄의 영역',
      col: 0,
      row: 10,
      winFaction: 'CULT',
      next: { WEST: null, NORTH: null, EAST: null },
    },
    {
      id: 'q_win_sailor',
      label: '블루워터 베이',
      col: 2,
      row: 8,
      winFaction: 'SAILOR',
      customXY: { x: 324, y: 74 },
      next: { WEST: null, NORTH: null, EAST: null },
    },
  ];

  return {
    type: 'QUICK',
    name: '짧은 여정 (Quick Journey)',
    description: '5~7인 추천 · 공식 19장 덱 · 선실 수색 3 · 크라켄 제물 2',
    startNodeId: 'q_0_0',
    islandPosition: { x: cx, y: Math.round((baseY - 3 * dy) * 10) / 10 },
    hasSupplyLine: false,
    hexRadius: R,
    nodes: buildNodesFromHexSpecs(specs, R, cx, baseY),
  };
}

/**
 * 2. 긴 여정 (Long Journey — 공식 설명서 6~7쪽 실물 보드 1:1)
 * - 맵 액션 토큰: 선실 수색 4개, 채찍질 2개, 혀 자르기 1개, 크라켄에게 제물 바치기 3개
 * - 중앙 섬: `(0, 4)`(선실 수색)와 `(0, 6)`(혀 자르기) 사이 가로 경계 차단
 * - 보급로: SOUTH 해역(연청록, 혀 자르기 칸 포함) -> NORTH 해역(짙은 바다) 경계 통과 시 총 3정 미만 전원 보충
 */
function buildLongMap(): SeaMap {
  const R = 26;
  const cx = 210;
  const baseY = 320;
  const dy = (Math.sqrt(3) / 2) * R;

  const specs: HexSpec[] = [
    // Row 0: 출항지
    {
      id: 'l_0_0',
      label: '출항지 (크랩 아일랜드)',
      col: 0,
      row: 0,
      zone: 'SOUTH',
      next: { WEST: 'l_m1_1', NORTH: 'l_0_2', EAST: 'l_1_1' },
    },

    // Row 1 (양쪽 바위 절벽으로 인해 외측 이동은 북쪽 칸과 합류)
    {
      id: 'l_m1_1',
      label: '남서 연안',
      col: -1,
      row: 1,
      zone: 'SOUTH',
      next: { WEST: 'l_m1_3', NORTH: 'l_m1_3', EAST: 'l_0_2' },
    },
    {
      id: 'l_1_1',
      label: '남동 연안',
      col: 1,
      row: 1,
      zone: 'SOUTH',
      next: { WEST: 'l_0_2', NORTH: 'l_1_3', EAST: 'l_1_3' },
    },

    // Row 2
    {
      id: 'l_0_2',
      label: '남부 해협',
      col: 0,
      row: 2,
      zone: 'SOUTH',
      next: { WEST: 'l_m1_3', NORTH: 'l_0_4', EAST: 'l_1_3' },
    },

    // Row 3 (선실 수색 #1, #2)
    {
      id: 'l_m1_3',
      label: '선실 수색 (남서)',
      col: -1,
      row: 3,
      action: 'CABIN_SEARCH',
      zone: 'SOUTH',
      next: { WEST: 'l_m2_4', NORTH: 'l_m1_5', EAST: 'l_0_4' },
    },
    {
      id: 'l_1_3',
      label: '선실 수색 (남동)',
      col: 1,
      row: 3,
      action: 'CABIN_SEARCH',
      zone: 'SOUTH',
      next: { WEST: 'l_0_4', NORTH: 'l_1_5', EAST: 'l_2_4' },
    },

    // Row 4 (서쪽 끝 선실 수색 #3, 중앙 선실 수색 #4, 동쪽 끝 일반)
    {
      id: 'l_m2_4',
      label: '선실 수색 (서부)',
      col: -2,
      row: 4,
      action: 'CABIN_SEARCH',
      zone: 'SOUTH',
      next: { WEST: 'l_m2_6', NORTH: 'l_m2_6', EAST: 'l_m1_5' },
    },
    {
      id: 'l_0_4',
      label: '선실 수색 (중앙)',
      col: 0,
      row: 4,
      action: 'CABIN_SEARCH',
      zone: 'SOUTH',
      // 중앙 섬이 (0, 6) 혀 자르기로의 직진을 차단 -> 빨강·노랑 모두 (-1, 5)로 이동
      next: { WEST: 'l_m1_5', NORTH: 'l_m1_5', EAST: 'l_1_5' },
    },
    {
      id: 'l_2_4',
      label: '동부 연안',
      col: 2,
      row: 4,
      zone: 'SOUTH',
      next: { WEST: 'l_1_5', NORTH: 'l_2_6', EAST: 'l_2_6' },
    },

    // Row 5 (섬 좌우)
    {
      id: 'l_m1_5',
      label: '섬 서쪽 해협',
      col: -1,
      row: 5,
      zone: 'SOUTH',
      next: { WEST: 'l_m2_6', NORTH: 'l_m1_7', EAST: 'l_0_6' },
    },
    {
      id: 'l_1_5',
      label: '섬 동쪽 해협',
      col: 1,
      row: 5,
      zone: 'SOUTH',
      next: { WEST: 'l_0_6', NORTH: 'l_1_7', EAST: 'l_2_6' },
    },

    // Row 6: 중앙 혀 자르기(SOUTH — 상단 3변이 보급로), 좌우 깊은 바다(NORTH)
    {
      id: 'l_m2_6',
      label: '서부 깊은 바다',
      col: -2,
      row: 6,
      zone: 'NORTH',
      next: { WEST: 'l_m3_7', NORTH: 'l_m2_8', EAST: 'l_m1_7' },
    },
    {
      id: 'l_0_6',
      label: '혀 자르기 해역',
      col: 0,
      row: 6,
      action: 'OFF_WITH_TONGUE',
      zone: 'SOUTH',
      next: { WEST: 'l_m1_7', NORTH: 'l_0_8', EAST: 'l_1_7' },
    },
    {
      id: 'l_2_6',
      label: '동부 깊은 바다',
      col: 2,
      row: 6,
      zone: 'NORTH',
      next: { WEST: 'l_1_7', NORTH: 'l_2_8', EAST: 'l_3_7' },
    },

    // Row 7 (채찍질 #1, #2 + 좌우 외해)
    {
      id: 'l_m3_7',
      label: '서쪽 끝 심해',
      col: -3,
      row: 7,
      zone: 'NORTH',
      next: { WEST: 'l_win_pirate', NORTH: 'l_m2_8', EAST: 'l_m2_8' },
    },
    {
      id: 'l_m1_7',
      label: '채찍질 (서)',
      col: -1,
      row: 7,
      action: 'FLOGGING',
      zone: 'NORTH',
      next: { WEST: 'l_m2_8', NORTH: 'l_m1_9', EAST: 'l_0_8' },
    },
    {
      id: 'l_1_7',
      label: '채찍질 (동)',
      col: 1,
      row: 7,
      action: 'FLOGGING',
      zone: 'NORTH',
      next: { WEST: 'l_0_8', NORTH: 'l_1_9', EAST: 'l_2_8' },
    },
    {
      id: 'l_3_7',
      label: '동쪽 끝 심해',
      col: 3,
      row: 7,
      zone: 'NORTH',
      next: { WEST: 'l_2_8', NORTH: 'l_2_8', EAST: 'l_win_sailor' },
    },

    // Row 8
    {
      id: 'l_m2_8',
      label: '크림슨 코브 외해',
      col: -2,
      row: 8,
      zone: 'NORTH',
      next: { WEST: 'l_win_pirate', NORTH: 'l_m1_9', EAST: 'l_m1_9' },
    },
    {
      id: 'l_0_8',
      label: '중앙 심해',
      col: 0,
      row: 8,
      zone: 'NORTH',
      next: { WEST: 'l_m1_9', NORTH: 'l_0_10', EAST: 'l_1_9' },
    },
    {
      id: 'l_2_8',
      label: '블루워터 베이 외해',
      col: 2,
      row: 8,
      zone: 'NORTH',
      next: { WEST: 'l_1_9', NORTH: 'l_1_9', EAST: 'l_win_sailor' },
    },

    // Row 9 (크라켄에게 제물 바치기 #1, #2)
    {
      id: 'l_m1_9',
      label: '크라켄 제물 (서)',
      col: -1,
      row: 9,
      action: 'FEED_THE_KRAKEN',
      zone: 'NORTH',
      next: { WEST: 'l_win_pirate', NORTH: 'l_win_pirate', EAST: 'l_0_10' },
    },
    {
      id: 'l_1_9',
      label: '크라켄 제물 (동)',
      col: 1,
      row: 9,
      action: 'FEED_THE_KRAKEN',
      zone: 'NORTH',
      next: { WEST: 'l_0_10', NORTH: 'l_win_sailor', EAST: 'l_win_sailor' },
    },

    // Row 10 (크라켄에게 제물 바치기 #3 — 황금 크라켄 바로 아래!)
    {
      id: 'l_0_10',
      label: '크라켄 제물 (중앙)',
      col: 0,
      row: 10,
      action: 'FEED_THE_KRAKEN',
      zone: 'NORTH',
      next: { WEST: 'l_win_pirate', NORTH: 'l_win_cult', EAST: 'l_win_sailor' },
    },

    // 최종 승리 구역 3곳
    {
      id: 'l_win_pirate',
      label: '크림슨 코브',
      col: -2,
      row: 10,
      zone: 'NORTH',
      winFaction: 'PIRATE',
      customXY: { x: 104, y: 76 },
      next: { WEST: null, NORTH: null, EAST: null },
    },
    {
      id: 'l_win_cult',
      label: '크라켄의 영역',
      col: 0,
      row: 12,
      zone: 'NORTH',
      winFaction: 'CULT',
      next: { WEST: null, NORTH: null, EAST: null },
    },
    {
      id: 'l_win_sailor',
      label: '블루워터 베이',
      col: 2,
      row: 10,
      zone: 'NORTH',
      winFaction: 'SAILOR',
      customXY: { x: 316, y: 76 },
      next: { WEST: null, NORTH: null, EAST: null },
    },
  ];

  return {
    type: 'LONG',
    name: '긴 여정 (Long Journey)',
    description: '7~11인 추천 · 공식 23장 덱 · 보급로 · 수색 4 · 채찍 2 · 혀 1 · 제물 3',
    startNodeId: 'l_0_0',
    islandPosition: { x: cx, y: Math.round((baseY - 5 * dy) * 10) / 10 },
    hasSupplyLine: true,
    hexRadius: R,
    nodes: buildNodesFromHexSpecs(specs, R, cx, baseY),
  };
}

export const SEA_MAPS: Record<MapType, SeaMap> = {
  QUICK: buildQuickMap(),
  LONG: buildLongMap(),
};

export function getSeaMap(mapType: MapType): SeaMap {
  return SEA_MAPS[mapType];
}
