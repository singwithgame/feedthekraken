/**
 * 어드민 비밀번호 인증 및 플레이어 세션 ID 관리
 * - 어드민 비밀번호는 .env / .env.local의 VITE_ADMIN_PASSWORD로 설정합니다.
 * - 각 브라우저 탭마다 고유한 playerId를 sessionStorage에 유지하여,
 *   새로고침 시 재접속이 유지되고 멀티 탭 테스트도 자연스럽게 가능합니다.
 */

const ADMIN_SESSION_KEY = 'ftk_admin_authed_v1';
const PLAYER_ID_SESSION_KEY = 'ftk_player_id_v1';

function getConfiguredAdminPassword(): string {
  const envPwd = (import.meta.env.VITE_ADMIN_PASSWORD as string | undefined)?.trim();
  return envPwd && envPwd.length > 0 ? envPwd : 'kraken-admin';
}

export function verifyAdminPassword(input: string): boolean {
  const ok = input.trim() === getConfiguredAdminPassword();
  if (ok) {
    sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
  }
  return ok;
}

export function isAdminAuthenticated(): boolean {
  return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
}

export function logoutAdmin(): void {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
}

export function getOrCreatePlayerId(): string {
  const existing = sessionStorage.getItem(PLAYER_ID_SESSION_KEY);
  if (existing) return existing;

  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `pl_${crypto.randomUUID().slice(0, 12)}`
      : `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  sessionStorage.setItem(PLAYER_ID_SESSION_KEY, generated);
  return generated;
}
