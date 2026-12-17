import { describe, expect, it } from 'vitest';
import {
  createInitialGameState,
  createLobbyRoomState,
  generateRoomCode,
  PLAYER_COUNT_CONFIGS,
} from '../src/engine/setup';
import {
  dispatchGameAction,
  findNextDrunkCaptain,
  getConvertibleTargets,
} from '../src/engine/reducer';
import { getNextBotAction } from '../src/engine/bot';
import { getSeaMap } from '../src/engine/maps';
import { GameState } from '../src/engine/types';

/** 재현 가능한 테스트를 위한 균등 분포 시드 PRNG (Mulberry32) */
function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePlayers(count: number, allBots = false) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `선원${i + 1}`,
    isBot: allBots,
  }));
}

describe('피드 더 크라켄 공식 설명서(한국어판 PDF) 1:1 일치 검증', () => {
  it('1. 인원별(5~11인) 공식 진영 구성, 5인 랜덤 1장 제외, 반란 기준치, 비번 표식 개수가 정확하다', () => {
    let saw3S1P = false;
    let saw2S2P = false;
    for (let seed = 1; seed <= 30; seed += 1) {
      const s5 = createInitialGameState({
        playerSpecs: makePlayers(5, true),
        rng: seededRng(seed),
      });
      const sailors = s5.players.filter((p) => p.faction === 'SAILOR').length;
      const pirates = s5.players.filter((p) => p.faction === 'PIRATE').length;
      const leaders = s5.players.filter((p) => p.faction === 'CULT_LEADER').length;
      expect(leaders).toBe(1);
      expect(sailors + pirates).toBe(4);
      expect(s5.mutinyThreshold).toBe(3);
      expect(s5.offDutySignsCount).toBe(1);
      if (sailors === 3 && pirates === 1) saw3S1P = true;
      if (sailors === 2 && pirates === 2) saw2S2P = true;
    }
    expect(saw3S1P).toBe(true);
    expect(saw2S2P).toBe(true);

    const expectedTable: Record<
      number,
      { s: number; p: number; cl: number; c: number; m: number; od: number }
    > = {
      6: { s: 3, p: 2, cl: 1, c: 0, m: 3, od: 1 },
      7: { s: 4, p: 2, cl: 1, c: 0, m: 3, od: 2 },
      8: { s: 4, p: 3, cl: 1, c: 0, m: 4, od: 2 },
      9: { s: 5, p: 3, cl: 1, c: 0, m: 4, od: 3 },
      10: { s: 5, p: 4, cl: 1, c: 0, m: 5, od: 3 },
      11: { s: 5, p: 4, cl: 1, c: 1, m: 5, od: 3 },
    };

    for (let count = 6; count <= 11; count += 1) {
      const state = createInitialGameState({
        playerSpecs: makePlayers(count, true),
        rng: seededRng(count * 17),
      });
      const exp = expectedTable[count];
      expect(state.players.filter((p) => p.faction === 'SAILOR')).toHaveLength(exp.s);
      expect(state.players.filter((p) => p.faction === 'PIRATE')).toHaveLength(exp.p);
      expect(state.players.filter((p) => p.faction === 'CULT_LEADER')).toHaveLength(exp.cl);
      expect(state.players.filter((p) => p.faction === 'CULTIST')).toHaveLength(exp.c);
      expect(state.mutinyThreshold).toBe(exp.m);
      expect(state.offDutySignsCount).toBe(exp.od);
      expect(state.players.every((p) => p.guns === 3)).toBe(true);
    }

    expect(() => createInitialGameState({ playerSpecs: makePlayers(4, true) })).toThrow();
    expect(() => createInitialGameState({ playerSpecs: makePlayers(12, true) })).toThrow();
  });

  it('2. 공식 설명서 4·6쪽 항해 카드 덱 매수가 짧은 여정 19장(무장 해제 2 포함) / 긴 여정 23장으로 정확하다', () => {
    const quick = createInitialGameState({
      playerSpecs: makePlayers(6, true),
      mapType: 'QUICK',
      rng: seededRng(11),
    });
    expect(quick.navDeck).toHaveLength(19);
    expect(quick.navDeck.filter((c) => c.direction === 'NORTH' && c.action === 'CULT_UPRISING')).toHaveLength(5);
    expect(quick.navDeck.filter((c) => c.direction === 'EAST' && c.action === 'DRUNK')).toHaveLength(3);
    expect(quick.navDeck.filter((c) => c.direction === 'EAST' && c.action === 'DISARMED')).toHaveLength(2);
    expect(quick.navDeck.filter((c) => c.direction === 'WEST' && c.action === 'DRUNK')).toHaveLength(5);
    expect(quick.navDeck.filter((c) => c.direction === 'WEST' && c.action === 'MERMAID')).toHaveLength(2);
    expect(quick.navDeck.filter((c) => c.direction === 'WEST' && c.action === 'TELESCOPE')).toHaveLength(2);
    expect(quick.navDeck.some((c) => c.action === 'ARMED' || c.action === 'NONE')).toBe(false);

    const long = createInitialGameState({
      playerSpecs: makePlayers(8, true),
      mapType: 'LONG',
      rng: seededRng(12),
    });
    expect(long.navDeck).toHaveLength(23);
    expect(long.navDeck.filter((c) => c.direction === 'NORTH' && c.action === 'CULT_UPRISING')).toHaveLength(6);
    expect(long.navDeck.filter((c) => c.direction === 'EAST' && c.action === 'DRUNK')).toHaveLength(4);
    expect(long.navDeck.filter((c) => c.direction === 'EAST' && c.action === 'DISARMED')).toHaveLength(2);
    expect(long.navDeck.filter((c) => c.direction === 'WEST' && c.action === 'ARMED')).toHaveLength(2);
    expect(long.navDeck.some((c) => c.action === 'NONE')).toBe(false);
  });

  it('3. 실물 보드 양면(짧은 여정 / 긴 여정)의 맵 액션 토큰 개수·위치·섬 우회·지명이 1:1 정확하다', () => {
    const quick = getSeaMap('QUICK');
    const qNodes = Object.values(quick.nodes);
    // 짧은 여정: 선실 수색 3, 크라켄 제물 2, 채찍질 0, 혀 자르기 0
    expect(qNodes.filter((n) => n.action === 'CABIN_SEARCH').map((n) => n.id).sort()).toEqual(
      ['q_1_3', 'q_m1_3', 'q_m2_4']
    );
    expect(qNodes.filter((n) => n.action === 'FEED_THE_KRAKEN').map((n) => n.id).sort()).toEqual(
      ['q_1_7', 'q_m1_7']
    );
    expect(qNodes.filter((n) => n.action === 'FLOGGING')).toHaveLength(0);
    expect(qNodes.filter((n) => n.action === 'OFF_WITH_TONGUE')).toHaveLength(0);
    // 중앙 섬 우회(q_0_2에서 북쪽은 q_m1_3) & 좌우 크라켄 북쪽 화살표
    expect(quick.nodes.q_0_2.next.NORTH).toBe('q_m1_3');
    expect(quick.nodes.q_m1_7.next.NORTH).toBe('q_win_pirate');
    expect(quick.nodes.q_1_7.next.NORTH).toBe('q_win_sailor');
    expect(quick.nodes.q_win_sailor.label).toBe('블루워터 베이');
    expect(quick.nodes.q_win_pirate.label).toBe('크림슨 코브');

    const long = getSeaMap('LONG');
    const lNodes = Object.values(long.nodes);
    // 긴 여정: 선실 수색 4, 채찍질 2, 혀 자르기 1, 크라켄 제물 3
    expect(lNodes.filter((n) => n.action === 'CABIN_SEARCH').map((n) => n.id).sort()).toEqual(
      ['l_0_4', 'l_1_3', 'l_m1_3', 'l_m2_4']
    );
    expect(lNodes.filter((n) => n.action === 'FLOGGING').map((n) => n.id).sort()).toEqual(
      ['l_1_7', 'l_m1_7']
    );
    expect(lNodes.filter((n) => n.action === 'OFF_WITH_TONGUE').map((n) => n.id)).toEqual(
      ['l_0_6']
    );
    expect(lNodes.filter((n) => n.action === 'FEED_THE_KRAKEN').map((n) => n.id).sort()).toEqual(
      ['l_0_10', 'l_1_9', 'l_m1_9']
    );
    // 중앙 섬 우회(l_0_4에서 북쪽은 l_m1_5) & 보급로 존 경계
    expect(long.nodes.l_0_4.next.NORTH).toBe('l_m1_5');
    expect(long.nodes.l_0_6.zone).toBe('SOUTH');
    expect(long.nodes.l_0_8.zone).toBe('NORTH');
    expect(long.nodes.l_win_sailor.label).toBe('블루워터 베이');
    expect(long.nodes.l_win_pirate.label).toBe('크림슨 코브');

    // 모든 비승리 노드의 WEST/NORTH/EAST가 실존하는 노드로 연결되는지 무결성 전수 검사
    for (const seaMap of [quick, long]) {
      for (const node of Object.values(seaMap.nodes)) {
        if (node.winFaction) continue;
        for (const dir of ['WEST', 'NORTH', 'EAST'] as const) {
          const tid = node.next[dir];
          expect(tid).toBeTruthy();
          expect(seaMap.nodes[tid!]).toBeDefined();
        }
      }
    }
  });

  it('4. 긴 여정 보급로(Supply Line) 통과 시 총 3정 미만 생존자만 3정으로 자동 보충된다 (1회 한정)', () => {
    const base = createInitialGameState({
      playerSpecs: makePlayers(8, true),
      mapType: 'LONG',
      rng: seededRng(333),
    });
    const captainId = base.captainId;
    const [lt, nav, lowGunP, highGunP, deadLowP] = base.players.filter(
      (p) => p.id !== captainId
    );

    const state: GameState = {
      ...base,
      phase: 'NAVIGATOR_DECIDE',
      shipNodeId: 'l_0_6', // SOUTH (혀 자르기 칸) -> NORTH(l_0_8) 이동 시 보급로 통과!
      lieutenantId: lt.id,
      navigatorId: nav.id,
      logbookCards: [
        { id: 's1', direction: 'NORTH', action: 'NONE' },
        { id: 's2', direction: 'EAST', action: 'NONE' },
      ],
      players: base.players.map((p) => {
        if (p.id === lowGunP.id) return { ...p, guns: 1 };
        if (p.id === highGunP.id) return { ...p, guns: 4 };
        if (p.id === deadLowP.id) return { ...p, guns: 0, isAlive: false };
        return p;
      }),
    };

    const res = dispatchGameAction(state, {
      type: 'NAVIGATOR_CHOOSE_CARD',
      playerId: nav.id,
      chosenCardId: 's1',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.shipNodeId).toBe('l_0_8');
    expect(res.state.supplyLineCrossed).toBe(true);
    expect(res.state.players.find((p) => p.id === lowGunP.id)?.guns).toBe(3); // 1 -> 3 보충!
    expect(res.state.players.find((p) => p.id === highGunP.id)?.guns).toBe(4); // 4 유지!
    expect(res.state.players.find((p) => p.id === deadLowP.id)?.guns).toBe(0); // 탈락자 보충 안 됨!
  });

  it('5. 공식 11쪽 규칙: 항해 시작 전 덱이 4장 미만이면 심해 버림패와 합쳐 자동 리셔플된다', () => {
    const base = createInitialGameState({
      playerSpecs: makePlayers(5, true),
      rng: seededRng(444),
    });
    const captainId = base.captainId;
    const voters = base.players.filter((p) => p.id !== captainId);

    // 덱에 3장만 남고 심해에 6장이 있는 상태에서 반란 부결 -> 항해 시작 전 자동 리셔플(9장) -> 선장이 2장 뽑아 7장 남음!
    let state: GameState = {
      ...base,
      phase: 'MUTINY_VOTE',
      lieutenantId: voters[0].id,
      navigatorId: voters[1].id,
      navDeck: base.navDeck.slice(0, 3),
      discardPile: base.navDeck.slice(3, 9),
    };
    for (const v of voters) {
      const res = dispatchGameAction(
        state,
        { type: 'SUBMIT_MUTINY_VOTE', playerId: v.id, guns: 0 },
        seededRng(19)
      );
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }

    expect(state.phase).toBe('CAPTAIN_DRAW');
    expect(state.discardPile).toHaveLength(0);
    expect(state.pendingDrawCards).toHaveLength(2);
    expect(state.navDeck).toHaveLength(7);
  });

  it('6. 인원별 공식 비번(Off-duty) 표식이 5~6인(항해사 1명), 7~8인(항해사·부관 2명), 9~11인(항해사·부관·선장 3명)으로 배정된다', () => {
    for (const [count, expectedCount] of [
      [6, 1],
      [7, 2],
      [9, 3],
    ] as const) {
      const base = createInitialGameState({
        playerSpecs: makePlayers(count, true),
        rng: seededRng(40 + count),
      });
      const captainId = base.captainId;
      const [lt, nav] = base.players.filter((p) => p.id !== captainId);

      const navState: GameState = {
        ...base,
        phase: 'NAVIGATOR_DECIDE',
        lieutenantId: lt.id,
        navigatorId: nav.id,
        logbookCards: [
          { id: 't1', direction: 'EAST', action: 'NONE' },
          { id: 't2', direction: 'WEST', action: 'NONE' },
        ],
      };

      const res = dispatchGameAction(navState, {
        type: 'NAVIGATOR_CHOOSE_CARD',
        playerId: nav.id,
        chosenCardId: 't1',
      });
      expect(res.ok).toBe(true);
      if (!res.ok) return;

      const offDutyIds = res.state.players.filter((p) => p.isOffDuty).map((p) => p.id);
      expect(offDutyIds).toHaveLength(expectedCount);
      expect(offDutyIds).toContain(nav.id);
      if (expectedCount >= 2) expect(offDutyIds).toContain(lt.id);
      if (expectedCount >= 3) expect(offDutyIds).toContain(captainId);

      const nonOffDuty = res.state.players.find(
        (p) => p.id !== res.state.captainId && !p.isOffDuty
      )!;
      const blocked = dispatchGameAction(res.state, {
        type: 'APPOINT_CREW',
        playerId: res.state.captainId,
        lieutenantId: nav.id,
        navigatorId: nonOffDuty.id,
      });
      expect(blocked.ok).toBe(false);
    }
  });

  it('7. 반란 부결 시 권총 반환, 성공 시 소모 및 혀 뽑힘 플레이어는 총합 기여·새 선장 0정 처리된다', () => {
    const base = createInitialGameState({
      playerSpecs: makePlayers(5, true),
      rng: seededRng(202),
    });
    const captainId = base.captainId;
    const [mutedVoter, secondVoter, v3, v4] = base.players.filter((p) => p.id !== captainId);

    const state: GameState = {
      ...base,
      phase: 'MUTINY_VOTE',
      lieutenantId: v3.id,
      navigatorId: v4.id,
      players: base.players.map((p) =>
        p.id === mutedVoter.id ? { ...p, isMuted: true } : p
      ),
    };

    let failState = state;
    for (const [id, guns] of [
      [mutedVoter.id, 1],
      [secondVoter.id, 1],
      [v3.id, 0],
      [v4.id, 0],
    ] as const) {
      const res = dispatchGameAction(
        failState,
        { type: 'SUBMIT_MUTINY_VOTE', playerId: id, guns },
        seededRng(7)
      );
      expect(res.ok).toBe(true);
      if (res.ok) failState = res.state;
    }
    expect(failState.phase).toBe('CAPTAIN_DRAW');
    expect(failState.players.every((p) => p.guns === 3)).toBe(true);

    let winState = state;
    for (const [id, guns] of [
      [mutedVoter.id, 3],
      [secondVoter.id, 1],
      [v3.id, 0],
      [v4.id, 0],
    ] as const) {
      const res = dispatchGameAction(
        winState,
        { type: 'SUBMIT_MUTINY_VOTE', playerId: id, guns },
        seededRng(8)
      );
      expect(res.ok).toBe(true);
      if (res.ok) winState = res.state;
    }
    expect(winState.phase).toBe('APPOINT_CREW');
    expect(winState.captainId).toBe(secondVoter.id);
    expect(winState.players.find((p) => p.id === mutedVoter.id)?.guns).toBe(0);
    expect(winState.players.find((p) => p.id === secondVoter.id)?.guns).toBe(2);
  });

  it('8. 공식 반란 3인 동률 연쇄 탈락 지명(현 선장 -> 직전 탈락자 -> 최후 1인 선장)이 정확히 작동한다', () => {
    const base = createInitialGameState({
      playerSpecs: makePlayers(5, true),
      rng: seededRng(250),
    });
    const captainId = base.captainId;
    const [a, b, c, d] = base.players.filter((p) => p.id !== captainId);

    let state: GameState = {
      ...base,
      phase: 'MUTINY_VOTE',
      lieutenantId: c.id,
      navigatorId: d.id,
    };
    for (const [id, guns] of [
      [a.id, 1],
      [b.id, 1],
      [c.id, 1],
      [d.id, 0],
    ] as const) {
      const res = dispatchGameAction(state, { type: 'SUBMIT_MUTINY_VOTE', playerId: id, guns });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }

    expect(state.phase).toBe('MUTINY_TIEBREAK');
    expect(state.mutinyTieEliminatorId).toBe(captainId);

    const step1 = dispatchGameAction(state, {
      type: 'RESOLVE_MUTINY_TIE',
      playerId: captainId,
      eliminatedPlayerId: a.id,
    });
    expect(step1.ok).toBe(true);
    if (!step1.ok) return;
    expect(step1.state.mutinyTieEliminatorId).toBe(a.id);

    const step2 = dispatchGameAction(step1.state, {
      type: 'RESOLVE_MUTINY_TIE',
      playerId: a.id,
      eliminatedPlayerId: b.id,
    });
    expect(step2.ok).toBe(true);
    if (!step2.ok) return;
    expect(step2.state.phase).toBe('APPOINT_CREW');
    expect(step2.state.captainId).toBe(c.id);
  });

  it('9. 항해사 투신 시 2장 비공개 폐기·탈락 후 공식 비상 항해(비번 허용 · 반란 생략)가 진행된다', () => {
    const base = createInitialGameState({
      playerSpecs: makePlayers(5, true),
      rng: seededRng(404),
    });
    const captainId = base.captainId;
    const [lt, nav, offDutyCrew] = base.players.filter((p) => p.id !== captainId);

    const navState: GameState = {
      ...base,
      phase: 'NAVIGATOR_DECIDE',
      lieutenantId: lt.id,
      navigatorId: nav.id,
      players: base.players.map((p) =>
        p.id === offDutyCrew.id ? { ...p, isOffDuty: true } : p
      ),
      logbookCards: [
        { id: 'lb1', direction: 'WEST', action: 'DRUNK' },
        { id: 'lb2', direction: 'WEST', action: 'DRUNK' },
      ],
      discardPile: [],
    };

    const afterJump = dispatchGameAction(navState, {
      type: 'NAVIGATOR_JUMP_OVERBOARD',
      playerId: nav.id,
    });
    expect(afterJump.ok).toBe(true);
    if (!afterJump.ok) return;

    expect(afterJump.state.phase).toBe('EMERGENCY_NAVIGATOR_PICK');
    const afterPick = dispatchGameAction(afterJump.state, {
      type: 'PICK_EMERGENCY_NAVIGATOR',
      playerId: captainId,
      navigatorId: offDutyCrew.id,
    });
    expect(afterPick.ok).toBe(true);
    if (!afterPick.ok) return;
    expect(afterPick.state.phase).toBe('CAPTAIN_DRAW');
    expect(afterPick.state.navigatorId).toBe(offDutyCrew.id);
  });

  it('10. 선실 수색은 개종 면역 부여 + 이미 개종된 광신도의 원래 가방과 촉수 신호를 함께 알린다', () => {
    const base = createInitialGameState({
      playerSpecs: makePlayers(5, true),
      rng: seededRng(303),
    });
    const leader = base.players.find((p) => p.faction === 'CULT_LEADER')!;
    const sailor = base.players.find((p) => p.faction === 'SAILOR')!;

    const searchState: GameState = {
      ...base,
      phase: 'MAP_ACTION',
      captainId: leader.id,
      pendingMapAction: 'CABIN_SEARCH',
      activeNavCard: { id: 'c1', direction: 'NORTH', action: 'CULT_UPRISING' },
      cultRitualDeck: ['CONVERSION'],
      players: base.players.map((p) =>
        p.id === sailor.id ? { ...p, faction: 'CULTIST' } : p
      ),
    };

    const afterSearch = dispatchGameAction(
      searchState,
      { type: 'RESOLVE_MAP_ACTION', playerId: leader.id, targetPlayerId: sailor.id },
      seededRng(9)
    );
    expect(afterSearch.ok).toBe(true);
    if (!afterSearch.ok) return;

    expect(afterSearch.state.privateNotices[0].inspectedPlayers?.[0].initialFaction).toBe('SAILOR');
    expect(afterSearch.state.privateNotices[0].inspectedPlayers?.[0].faction).toBe('CULTIST');
    expect(getConvertibleTargets(afterSearch.state).some((p) => p.id === sailor.id)).toBe(false);
  });

  it('11. 크라켄에게 먹이로 칸에서 광신도 교주가 제물이 되면 즉시 광신도 팀이 승리한다', () => {
    const base = createInitialGameState({
      playerSpecs: makePlayers(5, true),
      rng: seededRng(505),
    });
    const leader = base.players.find((p) => p.faction === 'CULT_LEADER')!;
    const captain = base.players.find((p) => p.id !== leader.id)!;

    const res = dispatchGameAction(
      { ...base, phase: 'MAP_ACTION', captainId: captain.id, pendingMapAction: 'FEED_THE_KRAKEN' },
      { type: 'RESOLVE_MAP_ACTION', playerId: captain.id, targetPlayerId: leader.id }
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.phase).toBe('GAME_OVER');
    expect(res.state.winner).toBe('CULT');
  });

  it('12. 만취(Drunk) 발동 시 혀 뽑힌 플레이어는 건너뛰고 항해 이력 최소 시계 방향 선원이 선장이 된다', () => {
    const base = createInitialGameState({
      playerSpecs: makePlayers(5, true),
      rng: seededRng(606),
    });
    const drunkState: GameState = {
      ...base,
      captainId: 'p1',
      players: base.players.map((p) => {
        if (p.id === 'p1') return { ...p, navHistoryCount: 1 };
        if (p.id === 'p2') return { ...p, navHistoryCount: 0, isMuted: true };
        if (p.id === 'p3') return { ...p, navHistoryCount: 2 };
        return { ...p, navHistoryCount: 0 };
      }),
    };
    expect(findNextDrunkCaptain(drunkState)?.id).toBe('p4');
  });

  it('13. 5인(짧은 여정), 8인(긴 여정), 11인(긴 여정) 실물 1:1 보드 전체 봇 시뮬레이션이 GAME_OVER까지 완주한다', () => {
    for (const [count, seed] of [
      [5, 777],
      [8, 888],
      [11, 999],
    ] as const) {
      const rng = seededRng(seed);
      let state = createInitialGameState({
        playerSpecs: makePlayers(count, true),
        rng,
      });

      let steps = 0;
      while (state.phase !== 'GAME_OVER' && steps < 600) {
        const botAction = getNextBotAction(state, rng);
        expect(botAction).not.toBeNull();
        const res = dispatchGameAction(state, botAction!, rng);
        expect(res.ok).toBe(true);
        if (res.ok) state = res.state;
        steps += 1;
      }

      expect(state.phase).toBe('GAME_OVER');
      expect(state.winner).toMatch(/^(SAILOR|PIRATE|CULT)$/);
    }
  });

  it('14. PLAYER_COUNT_CONFIGS에 5~11인 설정이 누락 없이 정의되어 있다', () => {
    for (let n = 5; n <= 11; n += 1) {
      expect(PLAYER_COUNT_CONFIGS[n]).toBeDefined();
    }
  });

  it('15. 6자리 숫자 방 코드, 대기실(LOBBY) 5~11인 입장·시작 흐름이 정확히 동작한다', () => {
    const rng = seededRng(1515);
    const code = generateRoomCode(rng);
    expect(code).toMatch(/^[0-9]{6}$/);

    let lobby = createLobbyRoomState({ roomCode: code, mapType: 'QUICK', rng });
    expect(lobby.phase).toBe('LOBBY');

    // 4명일 때는 시작 차단
    for (let i = 1; i <= 4; i += 1) {
      const joined = dispatchGameAction(lobby, {
        type: 'JOIN_LOBBY',
        playerId: `u${i}`,
        name: `플레이어${i}`,
      });
      expect(joined.ok).toBe(true);
      if (joined.ok) lobby = joined.state;
    }
    const tooFew = dispatchGameAction(lobby, { type: 'START_GAME' }, rng);
    expect(tooFew.ok).toBe(false);

    // 중복 닉네임 차단
    const dup = dispatchGameAction(lobby, {
      type: 'JOIN_LOBBY',
      playerId: 'u5',
      name: '플레이어1',
    });
    expect(dup.ok).toBe(false);

    // 5명째 입장 후 정상 시작 -> ROLE_REVEAL
    const j5 = dispatchGameAction(lobby, {
      type: 'JOIN_LOBBY',
      playerId: 'u5',
      name: '플레이어5',
    });
    expect(j5.ok).toBe(true);
    if (!j5.ok) return;

    const started = dispatchGameAction(j5.state, { type: 'START_GAME' }, rng);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.state.phase).toBe('ROLE_REVEAL');
    expect(started.state.roomCode).toBe(code);
    expect(started.state.players).toHaveLength(5);
  });

  it('16. 광신도 개종 시 교주 정체가 절대 노출되지 않으며 개종 전 원래 세력이 보존되고 별도 오픈 알림을 만들지 않는다', () => {
    const base = createInitialGameState({
      playerSpecs: makePlayers(6, true),
      rng: seededRng(1616),
    });
    const leader = base.players.find((p) => p.faction === 'CULT_LEADER')!;
    const sailor = base.players.find((p) => p.faction === 'SAILOR')!;

    const ritualState: GameState = {
      ...base,
      phase: 'CULT_RITUAL',
      activeCultRitual: 'CONVERSION',
    };

    const res = dispatchGameAction(ritualState, {
      type: 'RESOLVE_CULT_CONVERSION',
      playerId: leader.id,
      targetPlayerId: sailor.id,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const converted = res.state.players.find((p) => p.id === sailor.id)!;
    // 현재 세력은 광신도로 변경, 개종 전 원래 세력(선원)은 그대로 보존!
    expect(converted.faction).toBe('CULTIST');
    expect(converted.initialFaction).toBe('SAILOR');
    // 개종 대상자에게만 띄우는 노출성 PrivateNotice는 생성되지 않음 & 교주 이름 로그/알림에 미포함!
    expect(res.state.privateNotices).toHaveLength(0);
    expect(res.state.cultConversionCount).toBe(1);
    const cultLog = res.state.logs.find((l) => l.tone === 'cult')!;
    expect(cultLog).toBeDefined();
    expect(cultLog.message).not.toContain(leader.name);
    expect(cultLog.message).not.toContain(sailor.name);
  });
});
