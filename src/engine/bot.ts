import { Direction, GameAction, GameState, NavigationCard, Player } from './types';
import {
  getConvertibleTargets,
  getEligibleCrewCandidates,
  getEmergencyNavigatorCandidates,
  getMapActionTargets,
} from './reducer';

/**
 * 1인 테스트 및 룰 연습 모드용 전략적 AI 봇 엔진
 * 각 봇은 자신의 진영 목표(선원=동쪽, 해적=서쪽, 광신도=북쪽)에 맞춰 합리적으로 행동합니다.
 */

function preferredDirection(player: Player): Direction {
  if (player.faction === 'SAILOR') return 'EAST';
  if (player.faction === 'PIRATE') return 'WEST';
  return 'NORTH';
}

function scoreCardForPlayer(player: Player, card: NavigationCard): number {
  const pref = preferredDirection(player);
  let score = card.direction === pref ? 10 : 0;

  if (
    (player.faction === 'CULT_LEADER' || player.faction === 'CULTIST') &&
    card.action === 'CULT_UPRISING'
  ) {
    score += 5;
  }
  if (player.faction === 'SAILOR' && card.direction === 'WEST') score -= 4;
  if (player.faction === 'PIRATE' && card.direction === 'EAST') score -= 4;

  return score;
}

function pickBestCard(player: Player, cards: NavigationCard[]): NavigationCard {
  return [...cards].sort(
    (a, b) => scoreCardForPlayer(player, b) - scoreCardForPlayer(player, a)
  )[0];
}

export function getNextBotAction(
  state: GameState,
  rng: () => number = Math.random
): GameAction | null {
  if (state.phase === 'GAME_OVER') return null;

  // 1. 정체 확인 단계
  if (state.phase === 'ROLE_REVEAL') {
    const bot = state.players.find((p) => p.isBot && !p.hasSeenRole);
    return bot ? { type: 'CONFIRM_ROLE', playerId: bot.id } : null;
  }

  // 2. 항해팀 임명 단계
  if (state.phase === 'APPOINT_CREW') {
    const captain = state.players.find((p) => p.id === state.captainId);
    if (!captain?.isBot) return null;

    const { candidates } = getEligibleCrewCandidates(state);
    if (candidates.length < 2) return null;

    const sorted = [...candidates].sort((a, b) => {
      if (captain.faction === 'PIRATE') {
        const aAlly = a.faction === 'PIRATE' ? 1 : 0;
        const bAlly = b.faction === 'PIRATE' ? 1 : 0;
        if (aAlly !== bAlly) return bAlly - aAlly;
      }
      return rng() - 0.5;
    });

    return {
      type: 'APPOINT_CREW',
      playerId: captain.id,
      lieutenantId: sorted[0].id,
      navigatorId: sorted[1].id,
    };
  }

  // 3. 반란 투표 단계
  if (state.phase === 'MUTINY_VOTE') {
    const pendingBot = state.players.find(
      (p) =>
        p.isBot &&
        p.isAlive &&
        p.id !== state.captainId &&
        state.mutinyVotes[p.id] === undefined
    );
    if (!pendingBot) return null;

    if (pendingBot.id === state.lieutenantId || pendingBot.id === state.navigatorId) {
      return { type: 'SUBMIT_MUTINY_VOTE', playerId: pendingBot.id, guns: 0 };
    }

    const captain = state.players.find((p) => p.id === state.captainId);
    if (pendingBot.faction === 'PIRATE' && captain?.faction === 'PIRATE') {
      return { type: 'SUBMIT_MUTINY_VOTE', playerId: pendingBot.id, guns: 0 };
    }

    let guns = 0;
    if (pendingBot.guns > 0 && rng() < 0.28) {
      guns = rng() < 0.7 ? 1 : Math.min(2, pendingBot.guns);
    }
    return { type: 'SUBMIT_MUTINY_VOTE', playerId: pendingBot.id, guns };
  }

  // 3-1. 반란 동률 연쇄 탈락 지명
  if (state.phase === 'MUTINY_TIEBREAK') {
    const eliminator = state.players.find((p) => p.id === state.mutinyTieEliminatorId);
    if (!eliminator?.isBot || state.mutinyTieCandidates.length === 0) return null;
    const eliminatedId =
      state.mutinyTieCandidates[
        Math.floor(rng() * state.mutinyTieCandidates.length)
      ];
    return {
      type: 'RESOLVE_MUTINY_TIE',
      playerId: eliminator.id,
      eliminatedPlayerId: eliminatedId,
    };
  }

  // 4. 선장 카드 선택
  if (state.phase === 'CAPTAIN_DRAW') {
    const captain = state.players.find((p) => p.id === state.captainId);
    if (!captain?.isBot || state.pendingDrawCards.length === 0) return null;
    const best = pickBestCard(captain, state.pendingDrawCards);
    return {
      type: 'CAPTAIN_CHOOSE_CARD',
      playerId: captain.id,
      chosenCardId: best.id,
    };
  }

  // 5. 부관 카드 선택
  if (state.phase === 'LIEUTENANT_DRAW') {
    const lt = state.players.find((p) => p.id === state.lieutenantId);
    if (!lt?.isBot || state.pendingDrawCards.length === 0) return null;
    const best = pickBestCard(lt, state.pendingDrawCards);
    return {
      type: 'LIEUTENANT_CHOOSE_CARD',
      playerId: lt.id,
      chosenCardId: best.id,
    };
  }

  // 6. 항해사 최종 결정
  if (state.phase === 'NAVIGATOR_DECIDE') {
    const nav = state.players.find((p) => p.id === state.navigatorId);
    if (!nav?.isBot || state.logbookCards.length === 0) return null;
    const best = pickBestCard(nav, state.logbookCards);
    return {
      type: 'NAVIGATOR_CHOOSE_CARD',
      playerId: nav.id,
      chosenCardId: best.id,
    };
  }

  // 6-1. 비상 항해사 지명 (선장)
  if (state.phase === 'EMERGENCY_NAVIGATOR_PICK') {
    const captain = state.players.find((p) => p.id === state.captainId);
    if (!captain?.isBot) return null;
    const candidates = getEmergencyNavigatorCandidates(state);
    if (candidates.length === 0) return null;
    const chosen = candidates[Math.floor(rng() * candidates.length)];
    return {
      type: 'PICK_EMERGENCY_NAVIGATOR',
      playerId: captain.id,
      navigatorId: chosen.id,
    };
  }

  // 7. 맵 액션 대상 지정
  if (state.phase === 'MAP_ACTION') {
    const captain = state.players.find((p) => p.id === state.captainId);
    if (!captain?.isBot) return null;
    const targets = getMapActionTargets(state);
    if (targets.length === 0) return null;
    const chosen = targets[Math.floor(rng() * targets.length)];
    return {
      type: 'RESOLVE_MAP_ACTION',
      playerId: captain.id,
      targetPlayerId: chosen.id,
    };
  }

  // 8. 항해 카드 액션 (인어 / 망원경)
  if (state.phase === 'NAV_CARD_ACTION') {
    const actor = state.players.find((p) => p.id === state.navActionActorId);
    if (!actor?.isBot) return null;

    if (
      state.navActionSubPhase === 'MERMAID_PICK_PLAYER' ||
      state.navActionSubPhase === 'TELESCOPE_PICK_PLAYER'
    ) {
      const targets = getMapActionTargets(state);
      if (targets.length === 0) return null;
      const chosen = targets[Math.floor(rng() * targets.length)];
      return {
        type: 'PICK_NAV_ACTION_TARGET',
        playerId: actor.id,
        targetPlayerId: chosen.id,
      };
    }

    if (state.navActionSubPhase === 'MERMAID_VIEW_CARDS') {
      return { type: 'CONFIRM_MERMAID_VIEW', playerId: actor.id };
    }

    if (state.navActionSubPhase === 'TELESCOPE_DECIDE' && state.telescopeCard) {
      const keep = scoreCardForPlayer(actor, state.telescopeCard) >= 5;
      return {
        type: 'RESOLVE_TELESCOPE',
        playerId: actor.id,
        decision: keep ? 'KEEP' : 'DISCARD',
      };
    }
  }

  // 9. 광신도 의식
  if (state.phase === 'CULT_RITUAL') {
    const leader = state.players.find((p) => p.faction === 'CULT_LEADER');
    if (!leader?.isBot) return null;

    if (state.activeCultRitual === 'CONVERSION') {
      const convertible = getConvertibleTargets(state);
      const chosen =
        convertible.length > 0
          ? convertible[Math.floor(rng() * convertible.length)].id
          : null;
      return {
        type: 'RESOLVE_CULT_CONVERSION',
        playerId: leader.id,
        targetPlayerId: chosen,
      };
    }

    if (state.activeCultRitual === 'GUN_STASH') {
      const ally = state.players.find(
        (p) => p.isAlive && p.id !== leader.id && p.faction === 'CULTIST'
      );
      const other =
        ally ?? state.players.find((p) => p.isAlive && p.id !== leader.id);
      const distribution: Record<string, number> = other
        ? { [leader.id]: 2, [other.id]: 1 }
        : { [leader.id]: 3 };
      return {
        type: 'RESOLVE_CULT_GUN_STASH',
        playerId: leader.id,
        distribution,
      };
    }

    if (state.activeCultRitual === 'CULT_CABIN_SEARCH') {
      return { type: 'CONFIRM_CULT_CABIN_SEARCH', playerId: leader.id };
    }
  }

  return null;
}
