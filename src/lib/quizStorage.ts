import {
  saveQuizSessionToDb,
  getQuizSessionsFromDb,
  clearQuizSessionsFromDb,
} from "./indexedDbStorage";

export type QuizScope =
  | "adaptive"
  | "custom-topics"
  | "current-lesson"
  | "module"
  | "weak-spots"
  | "timed-blitz";

export type SprintTopicSource =
  | "unlocked"
  | "all"
  | "weak-spots"
  | "module"
  | "custom-topics";

export type QuizQuestionTypeFilter =
  | "predict-output"
  | "multiple-choice"
  | "find-bug"
  | "code-fill";

export type QuizDifficultyPref =
  | "adaptive"
  | "beginner"
  | "intermediate"
  | "advanced"
  | "mixed";

export interface SavedQuizPreset {
  id: string;
  name: string;
  scope: QuizScope;
  sprintTopicSource?: SprintTopicSource;
  selectedModuleId?: string;
  selectedLessonId?: string;
  customLessonIds?: string[];
  questionCount: number;
  timerSeconds: number | null;
  difficulty: QuizDifficultyPref;
  questionTypes: QuizQuestionTypeFilter[];
  autoAdvance: boolean;
  allowHints: boolean;
}

export interface LessonMasteryRecord {
  lessonId: string;
  lessonTitle: string;
  moduleId: string;
  moduleTitle: string;
  attempts: number;
  correct: number;
  lastAttemptedAt: number;
  streak: number;
}

export interface QuizQuestionAttempt {
  questionId: string;
  lessonId: string;
  topicTitle: string;
  question: string;
  codeSnippet?: string;
  options: string[];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
  xpEarned: number;
}

export interface QuizSessionRecord {
  id: string;
  timestamp: number;
  scope: QuizScope;
  scopeLabel: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  xpEarned: number;
  bestStreak: number;
  durationSeconds: number;
  missedLessonIds: string[];
  questionResults: QuizQuestionAttempt[];
}

const KEY_MASTERY = "milkypy_quiz_mastery_v1";
const KEY_HISTORY = "milkypy_quiz_history_v1";
const KEY_RECENT_QUESTIONS = "milkypy_seen_quiz_sigs_v1";
const KEY_CUSTOM_PRESETS = "milkypy_quiz_presets_v1";
export const MAX_RECENT_QUESTIONS = 150;

export function loadSavedQuizPresets(): SavedQuizPreset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY_CUSTOM_PRESETS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is SavedQuizPreset =>
            Boolean(item && typeof item.id === "string" && typeof item.name === "string")
        );
      }
    }
  } catch {
    // ignore storage read errors
  }
  return [];
}

export function saveCustomQuizPreset(preset: SavedQuizPreset): SavedQuizPreset[] {
  const existing = loadSavedQuizPresets();
  const next = [preset, ...existing.filter((p) => p.id !== preset.id)].slice(0, 24);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY_CUSTOM_PRESETS, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next;
}

export function deleteCustomQuizPreset(presetId: string): SavedQuizPreset[] {
  const next = loadSavedQuizPresets().filter((p) => p.id !== presetId);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY_CUSTOM_PRESETS, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next;
}

export function loadRecentQuizQuestions(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY_RECENT_QUESTIONS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((x): x is string => typeof x === "string").slice(-MAX_RECENT_QUESTIONS);
      }
    }
  } catch {
    // ignore storage read errors
  }
  return [];
}

export function saveRecentQuizQuestions(recent: string[]): string[] {
  const deduped: string[] = [];
  const seen = new Set<string>();
  // Iterate from end so the most recent position of any signature is preserved at the tail
  for (let i = recent.length - 1; i >= 0; i--) {
    const sig = recent[i];
    if (sig && !seen.has(sig)) {
      seen.add(sig);
      deduped.push(sig);
    }
  }
  deduped.reverse();
  const bounded = deduped.slice(-MAX_RECENT_QUESTIONS);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY_RECENT_QUESTIONS, JSON.stringify(bounded));
    } catch {
      // ignore quota errors
    }
  }
  return bounded;
}

export function appendRecentQuizQuestions(
  current: string[],
  additions: string[]
): string[] {
  if (additions.length === 0) return current;
  return saveRecentQuizQuestions([...current, ...additions]);
}

export function loadLessonMastery(): Record<string, LessonMasteryRecord> {
  try {
    const raw = localStorage.getItem(KEY_MASTERY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return parsed;
      }
    }
  } catch (e) {
    console.warn("Failed to load quiz mastery:", e);
  }
  return {};
}

export function saveLessonMastery(mastery: Record<string, LessonMasteryRecord>): void {
  try {
    localStorage.setItem(KEY_MASTERY, JSON.stringify(mastery));
  } catch (e) {
    console.warn("Failed to save quiz mastery:", e);
  }
}

export function recordLessonQuestionAttempt(
  currentMap: Record<string, LessonMasteryRecord>,
  params: {
    lessonId: string;
    lessonTitle: string;
    moduleId: string;
    moduleTitle: string;
    isCorrect: boolean;
  }
): Record<string, LessonMasteryRecord> {
  const prev = currentMap[params.lessonId] || {
    lessonId: params.lessonId,
    lessonTitle: params.lessonTitle,
    moduleId: params.moduleId,
    moduleTitle: params.moduleTitle,
    attempts: 0,
    correct: 0,
    lastAttemptedAt: 0,
    streak: 0,
  };

  const updated: LessonMasteryRecord = {
    ...prev,
    lessonTitle: params.lessonTitle || prev.lessonTitle,
    moduleId: params.moduleId || prev.moduleId,
    moduleTitle: params.moduleTitle || prev.moduleTitle,
    attempts: prev.attempts + 1,
    correct: prev.correct + (params.isCorrect ? 1 : 0),
    lastAttemptedAt: Date.now(),
    streak: params.isCorrect ? prev.streak + 1 : 0,
  };

  const nextMap = {
    ...currentMap,
    [params.lessonId]: updated,
  };
  saveLessonMastery(nextMap);
  return nextMap;
}

export function loadQuizHistorySync(): QuizSessionRecord[] {
  try {
    const raw = localStorage.getItem(KEY_HISTORY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn("Failed to load quiz history:", e);
  }
  return [];
}

export async function loadQuizHistory(): Promise<QuizSessionRecord[]> {
  const local = loadQuizHistorySync();
  try {
    const fromDb = await getQuizSessionsFromDb<QuizSessionRecord>();
    if (fromDb.length >= local.length && fromDb.length > 0) {
      return fromDb;
    }
  } catch {
    // Fallback cleanly to localStorage
  }
  return local;
}

export async function saveQuizSession(session: QuizSessionRecord): Promise<QuizSessionRecord[]> {
  const existing = loadQuizHistorySync();
  const next = [session, ...existing.filter((s) => s.id !== session.id)].slice(0, 40);
  try {
    localStorage.setItem(KEY_HISTORY, JSON.stringify(next));
  } catch (e) {
    console.warn("Failed to cache quiz history:", e);
  }
  saveQuizSessionToDb(session).catch(() => {});
  return next;
}

export async function clearAllQuizTracking(): Promise<void> {
  try {
    localStorage.removeItem(KEY_MASTERY);
    localStorage.removeItem(KEY_HISTORY);
    localStorage.removeItem(KEY_RECENT_QUESTIONS);
  } catch {
    // ignore
  }
  await clearQuizSessionsFromDb().catch(() => {});
}

export interface OverallQuizStats {
  totalQuizzes: number;
  totalQuestionsAnswered: number;
  totalCorrect: number;
  overallAccuracy: number;
  totalQuizXp: number;
  bestSessionStreak: number;
  weakLessonIds: string[];
}

export function computeOverallQuizStats(
  mastery: Record<string, LessonMasteryRecord>,
  history: QuizSessionRecord[]
): OverallQuizStats {
  const records = Object.values(mastery);
  const totalQuestionsAnswered = records.reduce((sum, r) => sum + r.attempts, 0);
  const totalCorrect = records.reduce((sum, r) => sum + r.correct, 0);
  const overallAccuracy =
    totalQuestionsAnswered > 0 ? Math.round((totalCorrect / totalQuestionsAnswered) * 100) : 0;

  const totalQuizXp = history.reduce((sum, s) => sum + (s.xpEarned || 0), 0);
  const bestSessionStreak = history.reduce((best, s) => Math.max(best, s.bestStreak || 0), 0);

  const weakLessonIds = records
    .filter((r) => r.attempts > 0 && r.correct / r.attempts < 0.75)
    .sort((a, b) => a.correct / a.attempts - b.correct / b.attempts)
    .map((r) => r.lessonId);

  return {
    totalQuizzes: history.length,
    totalQuestionsAnswered,
    totalCorrect,
    overallAccuracy,
    totalQuizXp,
    bestSessionStreak,
    weakLessonIds,
  };
}
