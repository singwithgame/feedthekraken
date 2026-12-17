import React from 'react';
import { getSeaMap } from '../engine/maps';
import { Direction, GameState, MapActionType, MapNode } from '../engine/types';
import { MAP_ACTION_LABELS } from '../engine/labels';

interface SeaMapSvgProps {
  state: GameState;
  /** 공용 보드 화면 등 큰 화면에서 여백과 크기를 키우는 모드 */
  large?: boolean;
}

const ACTION_BADGE_META: Record<
  Exclude<MapActionType, 'NONE'>,
  { symbol: string; color: string; strokeDash?: string }
> = {
  CABIN_SEARCH: { symbol: '수', color: '#38BDF8', strokeDash: '4 3' },
  FLOGGING: { symbol: '채', color: '#A78BFA', strokeDash: '2 3' },
  OFF_WITH_TONGUE: { symbol: '혀', color: '#FB7185' },
  FEED_THE_KRAKEN: { symbol: '제', color: '#F59E0B' },
};

const DIR_COLORS: Record<Direction, string> = {
  WEST: '#F43F5E',
  NORTH: '#F59E0B',
  EAST: '#38BDF8',
};

/** 평평한 상단(Flat-top) 정육각형 SVG 꼭짓점 문자열 생성 */
function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 180) * (60 * i);
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

/**
 * 다크 모드 미니멀리즘 실물 1:1 육각 항해 지도 (SVG)
 * - 짧은 여정(공식 4~5쪽) / 긴 여정(공식 6~7쪽)의 모든 육각 칸, 중앙 섬 장애물,
 *   긴 여정 보급로(Supply Line), 현재 배 위치에서 이동 가능한 서/북/동 방향을 정확히 표시합니다.
 */
export const SeaMapSvg: React.FC<SeaMapSvgProps> = ({ state, large = false }) => {
  const seaMap = getSeaMap(state.mapType);
  const allNodes = Object.values(seaMap.nodes);
  const seaHexes = allNodes.filter((n) => !n.winFaction);
  const winNodes = allNodes.filter((n) => Boolean(n.winFaction));
  const currentNode = seaMap.nodes[state.shipNodeId];
  const R = seaMap.hexRadius;

  // 현재 칸에서 WEST/NORTH/EAST 방향별 다음 목적지 그룹화 (같은 칸으로 2색이 합류하는 경우 동시 표시)
  const nextTargetDirections = new Map<string, Direction[]>();
  if (currentNode) {
    for (const dir of ['WEST', 'NORTH', 'EAST'] as const) {
      const tid = currentNode.next[dir];
      if (!tid) continue;
      const list = nextTargetDirections.get(tid) ?? [];
      list.push(dir);
      nextTargetDirections.set(tid, list);
    }
  }

  // 지나온 항로 선분
  const traveledSegments: Array<{ from: MapNode; to: MapNode }> = [];
  for (let i = 0; i < state.shipPath.length - 1; i += 1) {
    const a = seaMap.nodes[state.shipPath[i]];
    const b = seaMap.nodes[state.shipPath[i + 1]];
    if (a && b) traveledSegments.push({ from: a, to: b });
  }

  // 긴 여정 보급로(SOUTH <-> NORTH 경계) 점선 폴리라인 계산
  const supplyLinePath = (() => {
    if (!seaMap.hasSupplyLine) return null;
    const n = seaMap.nodes;
    const dy = (Math.sqrt(3) / 2) * R;
    const pts: Array<[number, number]> = [
      [n.l_m2_4.x - R, n.l_m2_4.y - dy],
      [n.l_m2_4.x + R * 0.5, n.l_m2_4.y - dy],
      [n.l_m1_5.x - R * 0.5, n.l_m1_5.y - dy],
      [n.l_m1_5.x + R * 0.5, n.l_m1_5.y - dy],
      [n.l_0_6.x - R * 0.5, n.l_0_6.y - dy],
      [n.l_0_6.x + R * 0.5, n.l_0_6.y - dy],
      [n.l_1_5.x - R * 0.5, n.l_1_5.y - dy],
      [n.l_1_5.x + R * 0.5, n.l_1_5.y - dy],
      [n.l_2_4.x - R * 0.5, n.l_2_4.y - dy],
      [n.l_2_4.x + R, n.l_2_4.y - dy],
    ];
    return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  })();

  return (
    <div
      className={`relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0E1623] ${
        large ? 'h-full' : ''
      }`}
    >
      {/* 상단 해역 범례 */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/8 px-3.5 py-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-3 font-medium">
          <span className="inline-flex items-center gap-1 text-rose-400">
            <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
            서·크림슨 코브(해적)
          </span>
          <span className="inline-flex items-center gap-1 text-amber-400">
            <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
            북·크라켄(광신도)
          </span>
          <span className="inline-flex items-center gap-1 text-sky-400">
            <span className="h-2 w-2 rounded-full bg-sky-400" aria-hidden="true" />
            동·블루워터 베이(선원)
          </span>
        </div>
        <span className="tabular-nums text-slate-500">
          덱 {state.navDeck.length} · 심해 {state.discardPile.length}
        </span>
      </div>

      {/* SVG 실물 1:1 육각 해역 보드 */}
      <div
        className={
          large
            ? 'flex min-h-0 flex-1 items-center justify-center p-2'
            : 'px-1.5 py-2'
        }
      >
        <svg
          role="img"
          aria-label={`${seaMap.name} 육각 항해 지도. 현재 위치: ${currentNode?.label ?? '출항지'}`}
          viewBox="0 0 420 356"
          className={`mx-auto select-none ${
            large ? 'h-full w-full max-h-full' : 'w-full max-h-[268px] sm:max-h-[308px]'
          }`}
        >
          <title>{`${seaMap.name} — 현재 배 위치: ${currentNode?.label ?? ''}`}</title>

          <defs>
            <radialGradient id="krakenGlow" cx="50%" cy="10%" r="45%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0E1623" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="pirateGlow" cx="18%" cy="22%" r="36%">
              <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0E1623" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="sailorGlow" cx="82%" cy="22%" r="36%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0E1623" stopOpacity="0" />
            </radialGradient>
          </defs>

          <rect x="0" y="0" width="420" height="356" fill="url(#krakenGlow)" />
          <rect x="0" y="0" width="420" height="356" fill="url(#pirateGlow)" />
          <rect x="0" y="0" width="420" height="356" fill="url(#sailorGlow)" />

          {/* 1. 육각 해역 타일 렌더링 */}
          {seaHexes.map((node) => {
            const isCurrent = node.id === state.shipNodeId;
            const isUsedAction = state.usedMapActionNodes.includes(node.id);
            const nextDirs = nextTargetDirections.get(node.id);
            const actionMeta =
              node.action !== 'NONE' ? ACTION_BADGE_META[node.action] : null;

            const baseFill =
              seaMap.hasSupplyLine && node.zone === 'NORTH'
                ? '#0D1E35' // 보급로 북쪽: 깊은 심해 블루
                : '#122638'; // 남쪽 연안: 밝은 심해 틸

            const strokeColor = isCurrent
              ? '#F8FAFC'
              : nextDirs && nextDirs.length === 1
                ? DIR_COLORS[nextDirs[0]]
                : nextDirs && nextDirs.length > 1
                  ? '#E2E8F0'
                  : actionMeta && !isUsedAction
                    ? actionMeta.color
                    : 'rgba(148, 163, 184, 0.24)';

            return (
              <g key={node.id}>
                <title>
                  {node.label}
                  {node.action !== 'NONE'
                    ? ` — ${MAP_ACTION_LABELS[node.action]}${isUsedAction ? ' (사용 완료)' : ''}`
                    : ''}
                </title>
                <polygon
                  points={hexPoints(node.x, node.y, R - 1.5)}
                  fill={isCurrent ? '#1E3A5F' : baseFill}
                  stroke={strokeColor}
                  strokeWidth={isCurrent ? 2.2 : nextDirs ? 2 : 1.1}
                  opacity={isUsedAction && !isCurrent && !nextDirs ? 0.65 : 1}
                />

                {/* 맵 액션 내부 점선/실선 강조 테두리 및 기호 */}
                {actionMeta && (
                  <>
                    <polygon
                      points={hexPoints(node.x, node.y, R - 5.5)}
                      fill="none"
                      stroke={isUsedAction ? '#475569' : actionMeta.color}
                      strokeWidth={node.action === 'FEED_THE_KRAKEN' ? 1.8 : 1.2}
                      strokeDasharray={actionMeta.strokeDash}
                      opacity={isUsedAction ? 0.4 : 0.85}
                    />
                    {!isCurrent && (
                      <text
                        x={node.x}
                        y={node.y + 4}
                        textAnchor="middle"
                        fill={isUsedAction ? '#64748B' : actionMeta.color}
                        fontSize={R > 28 ? '11' : '10'}
                        fontWeight="800"
                      >
                        {actionMeta.symbol}
                      </text>
                    )}
                  </>
                )}

                {/* 다음 이동 후보 방향 색상 점 표시 (2개 색이 합류하는 칸도 한눈에 확인) */}
                {nextDirs && !isCurrent && (
                  <g>
                    {nextDirs.map((dir, i) => {
                      const offsetX =
                        nextDirs.length === 2 ? (i === 0 ? -5 : 5) : 0;
                      return (
                        <circle
                          key={dir}
                          cx={node.x + offsetX}
                          cy={node.y + (actionMeta ? 13 : 0)}
                          r={3.8}
                          fill={DIR_COLORS[dir]}
                          stroke="#0B111A"
                          strokeWidth={1}
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            );
          })}

          {/* 2. 긴 여정 보급로 (Supply Line) 경계선 */}
          {supplyLinePath && (
            <g>
              <polyline
                points={supplyLinePath}
                fill="none"
                stroke={state.supplyLineCrossed ? '#475569' : '#E2E8F0'}
                strokeWidth={2}
                strokeDasharray="5 4"
                strokeOpacity={state.supplyLineCrossed ? 0.55 : 0.9}
              />
              <text
                x={38}
                y={seaMap.nodes.l_m2_4.y - (Math.sqrt(3) / 2) * R - 5}
                fill={state.supplyLineCrossed ? '#64748B' : '#CBD5E1'}
                fontSize="8.5"
                fontWeight="700"
              >
                {state.supplyLineCrossed ? '보급로(완료)' : '보급로 · 총 3정'}
              </text>
            </g>
          )}

          {/* 3. 중앙 섬 장애물 (직진 차단 표시) */}
          <g>
            <title>중앙 섬 — 정북 직진이 막혀 빨강·노랑 모두 서북쪽으로 우회합니다</title>
            <ellipse
              cx={seaMap.islandPosition.x}
              cy={seaMap.islandPosition.y}
              rx={16}
              ry={9}
              fill="#1E293B"
              stroke="#64748B"
              strokeWidth={1.3}
            />
            <path
              d={`M ${seaMap.islandPosition.x - 9} ${seaMap.islandPosition.y + 3} L ${seaMap.islandPosition.x - 2} ${seaMap.islandPosition.y - 6} L ${seaMap.islandPosition.x + 5} ${seaMap.islandPosition.y + 3} Z`}
              fill="#475569"
            />
            <path
              d={`M ${seaMap.islandPosition.x - 1} ${seaMap.islandPosition.y + 3} L ${seaMap.islandPosition.x + 5} ${seaMap.islandPosition.y - 4} L ${seaMap.islandPosition.x + 10} ${seaMap.islandPosition.y + 3} Z`}
              fill="#64748B"
            />
          </g>

          {/* 4. 최종 승리 구역 3곳 (크림슨 코브 / 크라켄 / 블루워터 베이) */}
          {winNodes.map((node) => {
            const isCurrent = node.id === state.shipNodeId;
            const nextDirs = nextTargetDirections.get(node.id);
            const fill =
              node.winFaction === 'PIRATE'
                ? '#F43F5E'
                : node.winFaction === 'SAILOR'
                  ? '#38BDF8'
                  : '#F59E0B';
            const title =
              node.winFaction === 'PIRATE'
                ? '크림슨 코브'
                : node.winFaction === 'SAILOR'
                  ? '블루워터 베이'
                  : '크라켄';

            if (node.winFaction === 'CULT') {
              return (
                <g key={node.id}>
                  <polygon
                    points={hexPoints(node.x, node.y, R - 2)}
                    fill={isCurrent ? '#F59E0B' : '#1E1B12'}
                    stroke={fill}
                    strokeWidth={isCurrent || nextDirs ? 2.6 : 1.8}
                  />
                  <text
                    x={node.x}
                    y={node.y + 3.5}
                    textAnchor="middle"
                    fill={isCurrent ? '#0B111A' : fill}
                    fontSize="10"
                    fontWeight="800"
                  >
                    {title}
                  </text>
                </g>
              );
            }

            return (
              <g key={node.id}>
                <rect
                  x={node.x - 42}
                  y={node.y - 14}
                  width={84}
                  height={28}
                  rx={14}
                  fill={isCurrent ? fill : '#0B111A'}
                  stroke={fill}
                  strokeWidth={isCurrent || nextDirs ? 2.5 : 1.6}
                />
                <text
                  x={node.x}
                  y={node.y + 3.5}
                  textAnchor="middle"
                  fill={isCurrent ? '#0B111A' : fill}
                  fontSize="10"
                  fontWeight="800"
                >
                  {title}
                </text>
              </g>
            );
          })}

          {/* 5. 현재 칸 -> 다음 3방향 점선 가이드 */}
          {currentNode &&
            (['WEST', 'NORTH', 'EAST'] as const).map((dir) => {
              const tid = currentNode.next[dir];
              if (!tid || !seaMap.nodes[tid]) return null;
              const target = seaMap.nodes[tid];
              // 같은 목적지로 2방향이 갈 때 선이 겹치지 않도록 미세 오프셋
              const dirsForTarget = nextTargetDirections.get(tid) ?? [dir];
              const idx = dirsForTarget.indexOf(dir);
              const offset = dirsForTarget.length === 2 ? (idx === 0 ? -2.5 : 2.5) : 0;
              return (
                <line
                  key={`next-${dir}`}
                  x1={currentNode.x + offset}
                  y1={currentNode.y}
                  x2={target.x + offset}
                  y2={target.y}
                  stroke={DIR_COLORS[dir]}
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  strokeOpacity={0.9}
                />
              );
            })}

          {/* 6. 이미 지나온 항로 궤적 */}
          {traveledSegments.map(({ from, to }, idx) => (
            <line
              key={`path-${idx}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke="#E2E8F0"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeOpacity={0.78}
            />
          ))}

          {/* 7. 현재 배 위치 마커 (Instabil호) */}
          {currentNode && (
            <g>
              <circle
                cx={currentNode.x}
                cy={currentNode.y}
                r={15}
                fill="none"
                stroke="#F8FAFC"
                strokeWidth={2}
                className="ship-pulse"
              />
              <circle
                cx={currentNode.x}
                cy={currentNode.y}
                r={10}
                fill="#F8FAFC"
                stroke="#0B111A"
                strokeWidth={2}
              />
              <path
                d={`M ${currentNode.x} ${currentNode.y - 5.5} L ${currentNode.x + 4.8} ${currentNode.y + 4} L ${currentNode.x} ${currentNode.y + 1.8} L ${currentNode.x - 4.8} ${currentNode.y + 4} Z`}
                fill="#0B111A"
              />
            </g>
          )}
        </svg>
      </div>

      {/* 하단 맵 액션 기호 범례 */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-white/8 bg-[#0B111A]/60 px-3 py-1.5 text-[11px] text-slate-400">
        <span>
          <strong className="text-sky-400">수</strong> 선실 수색
        </span>
        {seaMap.type === 'LONG' && (
          <>
            <span>
              <strong className="text-violet-400">채</strong> 채찍질
            </span>
            <span>
              <strong className="text-rose-400">혀</strong> 혀 자르기
            </span>
          </>
        )}
        <span>
          <strong className="text-amber-400">제</strong> 크라켄 제물
        </span>
      </div>
    </div>
  );
};
