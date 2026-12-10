import type { CareerAnalysisReport } from '../types/analysis';

const LEGACY_STORAGE_KEY = 'ai_career_intelligence_history_v1';
const LEGACY_OWNER_KEY = 'ai_career_intelligence_legacy_owner_v1';
const USER_STORAGE_PREFIX = 'ai_career_intelligence_history_v1_user_';
const MAX_HISTORY_ITEMS = 25;

function getUserStorageKey(userId: string): string {
  return `${USER_STORAGE_PREFIX}${userId}`;
}

function readReportsFromKey(key: string): CareerAnalysisReport[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CareerAnalysisReport =>
        Boolean(item && typeof item.id === 'string' && typeof item.createdAt === 'string')
    );
  } catch {
    return [];
  }
}

function claimLegacyHistoryIfEligible(userId: string): void {
  try {
    const userKey = getUserStorageKey(userId);
    if (window.localStorage.getItem(userKey) !== null) {
      return;
    }

    const legacyOwner = window.localStorage.getItem(LEGACY_OWNER_KEY);
    if (legacyOwner && legacyOwner !== userId) {
      return;
    }

    const legacyReports = readReportsFromKey(LEGACY_STORAGE_KEY);
    if (legacyReports.length === 0) {
      return;
    }

    const migrated = legacyReports
      .filter((item) => !item.ownerUserId || item.ownerUserId === userId)
      .map((item) => ({ ...item, ownerUserId: userId }));

    window.localStorage.setItem(LEGACY_OWNER_KEY, userId);
    window.localStorage.setItem(userKey, JSON.stringify(migrated));
  } catch {
    // Ignore storage quota/access errors gracefully
  }
}

export function getAnalysisHistory(userId?: string): CareerAnalysisReport[] {
  if (!userId) {
    return [];
  }
  claimLegacyHistoryIfEligible(userId);
  return readReportsFromKey(getUserStorageKey(userId)).filter(
    (item) => !item.ownerUserId || item.ownerUserId === userId
  );
}

export function saveAnalysisReport(
  report: CareerAnalysisReport,
  userId?: string
): CareerAnalysisReport[] {
  const effectiveUserId = userId || report.ownerUserId;
  if (!effectiveUserId) {
    return [];
  }

  const scopedReport: CareerAnalysisReport = {
    ...report,
    ownerUserId: effectiveUserId,
  };

  const existing = getAnalysisHistory(effectiveUserId).filter(
    (item) => item.id !== scopedReport.id
  );
  const updated = [scopedReport, ...existing].slice(0, MAX_HISTORY_ITEMS);
  try {
    window.localStorage.setItem(
      getUserStorageKey(effectiveUserId),
      JSON.stringify(updated)
    );
  } catch {
    // Ignore quota errors gracefully; current report remains active in memory
  }
  return updated;
}

export function deleteAnalysisReport(
  id: string,
  userId?: string
): CareerAnalysisReport[] {
  if (!userId) return [];
  const updated = getAnalysisHistory(userId).filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(getUserStorageKey(userId), JSON.stringify(updated));
  } catch {
    // Ignore storage error
  }
  return updated;
}

export function clearAnalysisHistory(userId?: string): CareerAnalysisReport[] {
  if (!userId) return [];
  try {
    window.localStorage.setItem(getUserStorageKey(userId), JSON.stringify([]));
  } catch {
    // Ignore storage error
  }
  return [];
}

export function mergeAnalysisHistoryCache(
  remoteReports: CareerAnalysisReport[],
  userId?: string
): CareerAnalysisReport[] {
  if (!userId) return [];
  const localReports = getAnalysisHistory(userId);
  const byId = new Map<string, CareerAnalysisReport>();

  for (const item of remoteReports) {
    if (item && typeof item.id === 'string') {
      byId.set(item.id, { ...item, ownerUserId: userId });
    }
  }
  for (const item of localReports) {
    if (item && typeof item.id === 'string' && !byId.has(item.id)) {
      byId.set(item.id, { ...item, ownerUserId: userId });
    }
  }

  const merged = Array.from(byId.values())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, MAX_HISTORY_ITEMS);

  try {
    window.localStorage.setItem(getUserStorageKey(userId), JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }

  return merged;
}


