import {
  CultRitualType,
  Direction,
  Faction,
  FloggingCard,
  GamePhase,
  MapActionType,
  NavCardActionType,
  WinnerFaction,
} from './types';

/** 공식 한국어 설명서(팝콘게임즈/Funtails) 기준 공통 한국어 라벨 모음 */

export const FACTION_LABELS: Record<Faction, string> = {
  SAILOR: '선원',
  PIRATE: '해적',
  CULT_LEADER: '광신도 우두머리',
  CULTIST: '광신도',
};

export const WINNER_LABELS: Record<WinnerFaction, string> = {
  SAILOR: '선원 세력 승리',
  PIRATE: '해적 세력 승리',
  CULT: '광신도 세력 승리',
};

export const DIRECTION_LABELS: Record<Direction, string> = {
  WEST: '서쪽 (크림슨 코브 / 빨강)',
  NORTH: '북쪽 (크라켄 / 노랑)',
  EAST: '동쪽 (블루워터 베이 / 파랑)',
};

export const DIRECTION_SHORT: Record<Direction, string> = {
  WEST: '서쪽',
  NORTH: '북쪽',
  EAST: '동쪽',
};

export const MAP_ACTION_LABELS: Record<MapActionType, string> = {
  NONE: '일반 해역',
  CABIN_SEARCH: '선실 수색',
  FLOGGING: '채찍질',
  OFF_WITH_TONGUE: '혀 자르기',
  FEED_THE_KRAKEN: '크라켄에게 제물 바치기',
};

export const MAP_ACTION_DESCRIPTIONS: Record<MapActionType, string> = {
  NONE: '특수 효과가 없는 평온한 해역입니다.',
  CABIN_SEARCH:
    '선장이 1명의 주머니를 비밀리에 확인합니다(이미 개종된 광신도라면 촉수 신호 포함). 대상자는 영구히 광신도가 될 수 없습니다.',
  FLOGGING:
    '선장이 1명을 채찍질하여 "나는 아니야..." 세력 카드 1장을 공개합니다. 대상자는 영구히 광신도가 될 수 없습니다.',
  OFF_WITH_TONGUE:
    '선장이 1명의 혀를 자릅니다. 말할 수 없으며, 반란 총합에는 기여하지만 새 선장 선출(0정 간주) 및 만취 선장 승계에서 제외됩니다.',
  FEED_THE_KRAKEN:
    '선장이 1명을 크라켄의 제물로 바칩니다. 제물이 광신도 우두머리라면 즉시 광신도 세력이 승리합니다!',
};

export const NAV_ACTION_LABELS: Record<NavCardActionType, string> = {
  NONE: '일반 항해',
  DRUNK: '만취 (선장 교체)',
  DISARMED: '무장 해제 (항해사 -1정)',
  ARMED: '무장 완료 (항해사 +1정)',
  MERMAID: '인어 (버림패 3장 열람)',
  TELESCOPE: '망원경 (덱 맨 위 조작)',
  CULT_UPRISING: '광신도 집회 (의식 발동)',
};

export const CULT_RITUAL_LABELS: Record<CultRitualType, string> = {
  CONVERSION: '광신도로 개종시키기',
  GUN_STASH: '광신도의 총 보관함',
  CULT_CABIN_SEARCH: '광신도 선실 수색',
};

export const CULT_RITUAL_DESCRIPTIONS: Record<CultRitualType, string> = {
  CONVERSION: '선실 수색·채찍질을 당하지 않은 생존자 1명을 비밀리에 광신도로 개종시킵니다.',
  GUN_STASH: '광신도 우두머리가 비밀리에 총 3정을 원하는 생존자들(최대 3명)에게 분배합니다.',
  CULT_CABIN_SEARCH: '광신도 우두머리가 이번 항해 팀(선장·부선장·항해사)의 현재 세력을 비밀리에 확인합니다.',
};

export const FLOGGING_LABELS: Record<FloggingCard, string> = {
  NOT_SAILOR: '선원 아님',
  NOT_PIRATE: '해적 아님',
  NOT_CULT: '광신도 아님',
};

export const PHASE_LABELS: Record<GamePhase, string> = {
  LOBBY: '대기실',
  ROLE_REVEAL: '세력 확인',
  APPOINT_CREW: '항해 팀 임명',
  MUTINY_VOTE: '충성심 검증',
  MUTINY_TIEBREAK: '반란 동률 탈락 지명',
  CAPTAIN_DRAW: '선장 카드 선택',
  LIEUTENANT_DRAW: '부선장 카드 선택',
  NAVIGATOR_DECIDE: '항해사 최종 결정',
  EMERGENCY_NAVIGATOR_PICK: '긴급 항해사 임명',
  MAP_ACTION: '지도 행동 해결',
  NAV_CARD_ACTION: '항해 카드 행동',
  CULT_RITUAL: '광신도 의식',
  GAME_OVER: '항해 종료',
};
