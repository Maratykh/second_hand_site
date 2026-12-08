/**
 * Admin Authentication Client for "Лавка Зомби"
 * Uses server-side scrypt verification, HttpOnly SameSite=Lax cookies,
 * and server-side rate limiting / lockout. Zero password hashes stored on client.
 */

const ATTEMPTS_KEY = 'zombie_admin_attempts';
const LEGACY_SESSION_KEY = 'zombie_admin_session';

export interface LockoutStatus {
  isLocked: boolean;
  remainingSeconds: number;
  remainingAttempts: number;
}

export function getLockoutStatus(): LockoutStatus {
  try {
    const raw = localStorage.getItem(ATTEMPTS_KEY);
    if (!raw) {
      return { isLocked: false, remainingSeconds: 0, remainingAttempts: 5 };
    }
    const data = JSON.parse(raw);
    const now = Date.now();

    if (data.lockoutUntil && data.lockoutUntil > now) {
      return {
        isLocked: true,
        remainingSeconds: Math.ceil((data.lockoutUntil - now) / 1000),
        remainingAttempts: 0,
      };
    }

    if (data.firstAttemptTime && now - data.firstAttemptTime > 15 * 60 * 1000) {
      localStorage.removeItem(ATTEMPTS_KEY);
      return { isLocked: false, remainingSeconds: 0, remainingAttempts: 5 };
    }

    const attempts = data.count || 0;
    return {
      isLocked: false,
      remainingSeconds: 0,
      remainingAttempts: Math.max(0, 5 - attempts),
    };
  } catch {
    return { isLocked: false, remainingSeconds: 0, remainingAttempts: 5 };
  }
}

function saveServerLockoutState(remainingAttempts: number, remainingSeconds: number): void {
  try {
    if (remainingSeconds > 0) {
      localStorage.setItem(
        ATTEMPTS_KEY,
        JSON.stringify({
          count: 5,
          firstAttemptTime: Date.now(),
          lockoutUntil: Date.now() + remainingSeconds * 1000,
        })
      );
    } else if (remainingAttempts >= 5) {
      localStorage.removeItem(ATTEMPTS_KEY);
    } else {
      localStorage.setItem(
        ATTEMPTS_KEY,
        JSON.stringify({
          count: Math.max(1, 5 - remainingAttempts),
          firstAttemptTime: Date.now(),
          lockoutUntil: 0,
        })
      );
    }
  } catch {}
}

export async function fetchAdminSession(): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/me', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { authenticated?: boolean };
    return Boolean(data.authenticated);
  } catch {
    return false;
  }
}

export function checkAdminSession(): boolean {
  // Real session lives in HttpOnly cookie verified via fetchAdminSession()
  return false;
}

export function getAdminHash(): string {
  return '';
}

export function clearAdminSession(): void {
  try {
    sessionStorage.removeItem(LEGACY_SESSION_KEY);
    localStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {}
  void fetch('/api/admin/logout', {
    method: 'POST',
    credentials: 'same-origin',
  }).catch(() => {});
}

export async function verifyAdminCredentials(
  usernameInput: string,
  passwordInput: string,
  rememberMe: boolean = true
): Promise<{ success: boolean; error?: string }> {
  const username = usernameInput.trim().toLowerCase();
  if (!username || !passwordInput) {
    return { success: false, error: 'Введите логин и пароль' };
  }

  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username, password: passwordInput, rememberMe }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      error?: string;
      remainingAttempts?: number;
      remainingSeconds?: number;
    };

    if (!res.ok || !data.success) {
      saveServerLockoutState(
        typeof data.remainingAttempts === 'number' ? data.remainingAttempts : 4,
        typeof data.remainingSeconds === 'number' ? data.remainingSeconds : 0
      );
      return {
        success: false,
        error: data.error || 'Неверный логин или пароль',
      };
    }

    saveServerLockoutState(5, 0);
    return { success: true };
  } catch {
    return {
      success: false,
      error: 'Не удалось связаться с сервером. Проверьте интернет.',
    };
  }
}

export async function changeAdminPassword(newPassword: string): Promise<boolean> {
  if (!newPassword || newPassword.length < 6) {
    throw new Error('Пароль должен содержать минимум 6 символов');
  }

  const res = await fetch('/api/admin/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ newPassword }),
  });

  if (res.status === 401) {
    clearAdminSession();
    throw new Error('Сессия устарела. Войдите в админку заново.');
  }

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Не удалось обновить пароль.');
  }

  return true;
}
