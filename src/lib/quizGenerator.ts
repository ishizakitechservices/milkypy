import { CurriculumLesson, CurriculumModule } from "../data/curriculum/schema";
import { UserProgress } from "../types";
import {
  LessonMasteryRecord,
  QuizScope,
  SprintTopicSource,
  QuizQuestionTypeFilter,
  QuizDifficultyPref,
  loadRecentQuizQuestions,
  appendRecentQuizQuestions,
} from "./quizStorage";
import {
  generateTopicPool,
  getQuestionSignature,
  pickFreshTopicQuestion,
} from "./quizBank";

export interface DynamicQuizQuestion {
  id: string;
  lessonId: string;
  moduleId?: string;
  moduleTitle?: string;
  topicTitle: string;
  conceptTag?: string;
  type: "predict-output" | "multiple-choice" | "find-bug" | "code-fill";
  question: string;
  codeSnippet?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  hint: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  source?: "procedural" | "curriculum" | "ai";
}

/**
 * Extract multiple-choice questions authored directly in curriculum.json
 */
export function extractCurriculumMcqs(
  lesson: CurriculumLesson,
  module: CurriculumModule
): DynamicQuizQuestion[] {
  const results: DynamicQuizQuestion[] = [];
  for (const section of lesson.sections || []) {
    if (section.type === "practice") {
      for (const q of section.questions || []) {
        if (
          q.type === "multiple-choice" &&
          Array.isArray(q.options) &&
          q.options.length >= 2
        ) {
          let correctIdx =
            typeof q.correctIndex === "number" ? q.correctIndex : -1;
          if (correctIdx < 0 && q.correctAnswer) {
            correctIdx = q.options.findIndex(
              (o) =>
                o.trim().toLowerCase() === q.correctAnswer!.trim().toLowerCase()
            );
          }
          if (correctIdx >= 0 && correctIdx < q.options.length) {
            results.push({
              id: `curr-${lesson.id}-${q.id}`,
              lessonId: lesson.id,
              moduleId: module.id,
              moduleTitle: module.title,
              topicTitle: lesson.title,
              conceptTag:
                lesson.conceptsIntroduced?.[0]?.replace(/^concept-/, "") ||
                "Curriculum",
              type: q.codeSnippet ? "predict-output" : "multiple-choice",
              question: q.question || q.prompt || "Choose the best answer:",
              codeSnippet: q.codeSnippet || undefined,
              options: q.options,
              correctIndex: correctIdx,
              explanation:
                q.explanation ||
                `Review "${lesson.title}" in ${module.title} for the full concept walkthrough.`,
              hint:
                q.hint ||
                "Think carefully about how Python evaluates each line.",
              difficulty:
                lesson.difficulty === "intermediate"
                  ? "intermediate"
                  : lesson.difficulty === "advanced"
                  ? "advanced"
                  : "beginner",
              source: "curriculum",
            });
          }
        }
      }
    }
  }
  return results;
}

/**
 * Generates a fresh, randomized procedural question from the 100+ per-topic bank
 * while avoiding recently presented/answered question signatures.
 */
export function generateRandomQuiz(
  lessonId: string,
  lessonTitle: string,
  _lessonConcept = "",
  preferredDifficulty?: "beginner" | "intermediate" | "advanced",
  moduleMeta?: { id: string; title: string },
  recentSignatures?: string[] | Set<string>
): DynamicQuizQuestion {
  const recentSet =
    recentSignatures instanceof Set
      ? recentSignatures
      : new Set(recentSignatures ?? loadRecentQuizQuestions());

  const q = pickFreshTopicQuestion(
    lessonId,
    lessonTitle,
    moduleMeta,
    recentSet,
    preferredDifficulty
  );
  appendRecentQuizQuestions(loadRecentQuizQuestions(), [getQuestionSignature(q)]);
  return q;
}

export interface AdaptiveDeckPlan {
  questions: DynamicQuizQuestion[];
  scopeLabel: string;
  selectionReason: string;
  targetLessonIds: string[];
  selectedSignatures: string[];
}

interface IndexedLesson {
  lesson: CurriculumLesson;
  module: CurriculumModule;
  globalIndex: number;
}

interface SelectionContext {
  recentHistory: string[];
  recentIndexMap: Map<string, number>;
  sessionSeen: Set<string>;
  conceptCounts: Map<string, number>;
  lessonCounts: Map<string, number>;
  typeCounts: Map<string, number>;
  topicWeights: Map<string, number>;
  masteryMap: Record<string, LessonMasteryRecord>;
  difficultyPref: QuizDifficultyPref;
  multiTopic: boolean;
  prevQuestion: DynamicQuizQuestion | null;
}

function scoreCandidateWeight(
  q: DynamicQuizQuestion,
  sig: string,
  ctx: SelectionContext,
  allowRecentFallback: boolean
): number {
  if (ctx.sessionSeen.has(sig)) return 0;

  // 1. Recency Penalty (prevents immediate repetition of previously answered/presented questions)
  const recencyIdx = ctx.recentIndexMap.get(sig);
  let recencyFactor = 1.0;
  if (recencyIdx !== undefined) {
    const distanceFromLatest = ctx.recentHistory.length - 1 - recencyIdx; // 0 = most recent
    if (!allowRecentFallback) {
      return 0;
    }
    // Even during fallback, strongly shield the most immediately answered items
    if (distanceFromLatest < 10) {
      recencyFactor = 0.001 / (11 - distanceFromLatest);
    } else {
      recencyFactor = Math.min(0.25, 0.015 * Math.log2(distanceFromLatest + 2));
    }
  }

  // 2. Concept Diversity (avoid picking multiple items testing the exact same sub-concept)
  const conceptKey = `${q.lessonId}::${q.conceptTag || "general"}`;
  const conceptHits = ctx.conceptCounts.get(conceptKey) || 0;
  const conceptFactor = Math.pow(0.18, conceptHits);

  // 3. Topic Balance & Rotation (interleave across selected lessons cleanly)
  const lessonHits = ctx.lessonCounts.get(q.lessonId) || 0;
  const balanceFactor = Math.pow(0.82, lessonHits);
  const consecutiveTopicPenalty =
    ctx.multiTopic && ctx.prevQuestion?.lessonId === q.lessonId ? 0.3 : 1.0;

  // 4. Question Type Diversity (mix predict-output, find-bug, code-fill, multiple-choice)
  const typeHits = ctx.typeCounts.get(q.type) || 0;
  const typeBalanceFactor = Math.pow(0.78, typeHits);
  const consecutiveTypePenalty =
    ctx.prevQuestion?.type === q.type ? 0.52 : 1.0;

  // 5. Mastery / Topic Priority Weight
  const topicPriority = ctx.topicWeights.get(q.lessonId) ?? 1.0;

  // 6. Difficulty Weighting
  let difficultyFactor = 1.0;
  if (ctx.difficultyPref === "beginner") {
    difficultyFactor = q.difficulty === "beginner" ? 2.5 : 0.3;
  } else if (ctx.difficultyPref === "intermediate") {
    difficultyFactor =
      q.difficulty === "intermediate"
        ? 2.4
        : q.difficulty === "advanced"
        ? 1.2
        : 0.4;
  } else if (ctx.difficultyPref === "advanced") {
    difficultyFactor =
      q.difficulty === "advanced"
        ? 2.6
        : q.difficulty === "intermediate"
        ? 1.4
        : 0.25;
  } else if (ctx.difficultyPref === "adaptive") {
    const rec = ctx.masteryMap[q.lessonId];
    const acc = rec && rec.attempts > 0 ? rec.correct / rec.attempts : null;
    if (acc !== null && acc >= 0.75) {
      difficultyFactor = q.difficulty === "beginner" ? 0.75 : 1.45;
    } else if (acc !== null && acc < 0.6) {
      difficultyFactor = q.difficulty === "beginner" ? 1.55 : 0.85;
    }
  }

  const rawWeight =
    recencyFactor *
    conceptFactor *
    balanceFactor *
    consecutiveTopicPenalty *
    typeBalanceFactor *
    consecutiveTypePenalty *
    topicPriority *
    difficultyFactor;

  return Math.max(rawWeight, 1e-6);
}

function selectWeightedCandidate(
  candidatesPool: DynamicQuizQuestion[],
  ctx: SelectionContext
): DynamicQuizQuestion | null {
  const available = candidatesPool.filter(
    (q) => !ctx.sessionSeen.has(getQuestionSignature(q))
  );
  if (available.length === 0) return null;

  const hasFreshUnseen = available.some(
    (q) => !ctx.recentIndexMap.has(getQuestionSignature(q))
  );
  const allowRecentFallback = !hasFreshUnseen;

  const scored: { q: DynamicQuizQuestion; sig: string; weight: number }[] = [];
  let totalWeight = 0;

  for (const q of available) {
    const sig = getQuestionSignature(q);
    const weight = scoreCandidateWeight(q, sig, ctx, allowRecentFallback);
    if (weight > 0) {
      scored.push({ q, sig, weight });
      totalWeight += weight;
    }
  }

  if (scored.length === 0 || totalWeight <= 0) {
    return available[Math.floor(Math.random() * available.length)];
  }

  let threshold = Math.random() * totalWeight;
  for (const entry of scored) {
    threshold -= entry.weight;
    if (threshold <= 0) {
      return entry.q;
    }
  }
  return scored[scored.length - 1].q;
}

/**
 * Builds a weighted, diversity-enforced quiz deck drawn from authored curriculum MCQs
 * and the 100+ per-topic procedural question bank, preventing immediate repetition using
 * the quiz state's recent-question tracking array.
 */
export function buildAdaptiveQuizDeck(params: {
  progress: UserProgress;
  modules: CurriculumModule[];
  masteryMap: Record<string, LessonMasteryRecord>;
  scope: QuizScope;
  sprintTopicSource?: SprintTopicSource;
  selectedModuleId?: string;
  selectedLessonId?: string;
  customLessonIds?: string[];
  questionTypes?: QuizQuestionTypeFilter[];
  recentQuestionSignatures?: string[];
  count: number;
  difficulty: QuizDifficultyPref;
  markAsSeen?: boolean;
}): AdaptiveDeckPlan {
  const {
    progress,
    modules,
    masteryMap,
    scope,
    sprintTopicSource = "unlocked",
    selectedModuleId,
    selectedLessonId,
    customLessonIds,
    questionTypes,
    recentQuestionSignatures,
    count,
    difficulty,
    markAsSeen = false,
  } = params;

  const flat: IndexedLesson[] = [];
  let idx = 0;
  for (const mod of modules) {
    for (const lesson of mod.lessons) {
      flat.push({ lesson, module: mod, globalIndex: idx++ });
    }
  }

  if (flat.length === 0) {
    const q = generateRandomQuiz("custom", "Python Fundamentals");
    return {
      questions: [q],
      scopeLabel: "Python Practice",
      selectionReason: "General Python fundamentals",
      targetLessonIds: [],
      selectedSignatures: [getQuestionSignature(q)],
    };
  }

  const completedSet = new Set(progress.completedLessonIds || []);
  const activeId = progress.lastActiveLessonId || flat[0].lesson.id;

  let candidates: IndexedLesson[] = [];
  let scopeLabel = "Recommended";
  let selectionReason = "";
  const topicWeights = new Map<string, number>();

  if (scope === "custom-topics") {
    const customSet = new Set(customLessonIds || []);
    candidates = flat.filter((item) => customSet.has(item.lesson.id));
    if (candidates.length === 0) {
      return {
        questions: [],
        scopeLabel: "Custom Topics",
        selectionReason: "Pick 1 or more topics to build a custom quiz.",
        targetLessonIds: [],
        selectedSignatures: [],
      };
    }
    scopeLabel =
      candidates.length === 1
        ? candidates[0].lesson.title
        : `Custom Mix (${candidates.length} topics)`;
    selectionReason = `Weighted mix across your ${candidates.length} chosen topic${
      candidates.length === 1 ? "" : "s"
    }, avoiding recently answered questions.`;
    for (const item of candidates) {
      const rec = masteryMap[item.lesson.id];
      let w = 1.0;
      if (!rec || rec.attempts === 0) w += 0.4;
      else if (rec.correct / rec.attempts < 0.75) w += 0.8;
      topicWeights.set(item.lesson.id, w);
    }
  } else if (scope === "current-lesson") {
    const targetId = selectedLessonId || activeId;
    const found = flat.find((item) => item.lesson.id === targetId) || flat[0];
    candidates = [found];
    scopeLabel = found.lesson.title;
    selectionReason = `100+ unique questions on ${found.lesson.title} (${found.module.title}).`;
    topicWeights.set(found.lesson.id, 1.0);
  } else if (scope === "module") {
    const targetMod =
      modules.find((m) => m.id === selectedModuleId) || modules[0];
    candidates = flat.filter((item) => item.module.id === targetMod.id);
    scopeLabel = targetMod.title;
    selectionReason = `Diverse weighted questions across all ${candidates.length} lessons in ${targetMod.title}.`;
    for (const item of candidates) {
      const rec = masteryMap[item.lesson.id];
      const w = !rec || rec.attempts === 0 ? 1.3 : rec.correct / rec.attempts < 0.75 ? 1.6 : 1.0;
      topicWeights.set(item.lesson.id, w);
    }
  } else if (scope === "weak-spots") {
    const weakRanked = flat
      .map((item) => {
        const rec = masteryMap[item.lesson.id];
        const acc =
          rec && rec.attempts > 0 ? rec.correct / rec.attempts : null;
        return { item, acc, attempts: rec?.attempts || 0 };
      })
      .filter((x) => x.acc !== null && x.acc < 0.8)
      .sort((a, b) => (a.acc ?? 1) - (b.acc ?? 1));

    if (weakRanked.length > 0) {
      candidates = weakRanked.map((x) => x.item);
      scopeLabel = "Review Mistakes";
      selectionReason = `Focusing on ${candidates.length} topic${
        candidates.length === 1 ? "" : "s"
      } where you scored under 80%.`;
      for (const entry of weakRanked) {
        topicWeights.set(entry.item.lesson.id, 2.2 - (entry.acc ?? 0));
      }
    } else {
      candidates = flat.filter(
        (item) =>
          completedSet.has(item.lesson.id) || item.lesson.id === activeId
      );
      if (candidates.length === 0) candidates = flat.slice(0, 4);
      scopeLabel = "Quick Review";
      selectionReason = "No weak topics yet. Reviewing your recent lessons.";
      for (const c of candidates) topicWeights.set(c.lesson.id, 1.0);
    }
  } else if (scope === "timed-blitz") {
    if (sprintTopicSource === "all") {
      candidates = flat;
      scopeLabel = "Sprint: All Topics";
      selectionReason = `Fast-paced sprint drawing from all ${flat.length} curriculum lessons.`;
      for (const c of candidates) topicWeights.set(c.lesson.id, 1.0);
    } else if (sprintTopicSource === "module") {
      const targetMod =
        modules.find((m) => m.id === selectedModuleId) || modules[0];
      candidates = flat.filter((item) => item.module.id === targetMod.id);
      scopeLabel = `Sprint: ${targetMod.title}`;
      selectionReason = `Rapid sprint across all ${candidates.length} lessons in ${targetMod.title}.`;
      for (const c of candidates) topicWeights.set(c.lesson.id, 1.0);
    } else if (sprintTopicSource === "custom-topics") {
      const customSet = new Set(customLessonIds || []);
      candidates = flat.filter((item) => customSet.has(item.lesson.id));
      if (candidates.length === 0) {
        return {
          questions: [],
          scopeLabel: "Custom Sprint",
          selectionReason: "Pick 1 or more topics for your custom Sprint.",
          targetLessonIds: [],
          selectedSignatures: [],
        };
      }
      scopeLabel = `Custom Sprint (${candidates.length})`;
      selectionReason = `Sprint across your ${candidates.length} chosen topic${
        candidates.length === 1 ? "" : "s"
      }.`;
      for (const c of candidates) topicWeights.set(c.lesson.id, 1.0);
    } else if (sprintTopicSource === "weak-spots") {
      const weakRanked = flat
        .map((item) => {
          const rec = masteryMap[item.lesson.id];
          const acc = rec && rec.attempts > 0 ? rec.correct / rec.attempts : null;
          return { item, acc };
        })
        .filter((x) => x.acc !== null && x.acc < 0.8)
        .sort((a, b) => (a.acc ?? 1) - (b.acc ?? 0));
      if (weakRanked.length > 0) {
        candidates = weakRanked.map((w) => w.item);
        scopeLabel = "Sprint: Weak Spots";
        selectionReason = `Fast sprint drilling your ${candidates.length} lowest-scoring topic${
          candidates.length === 1 ? "" : "s"
        }.`;
        for (const w of weakRanked) {
          topicWeights.set(w.item.lesson.id, 2.2 - (w.acc ?? 0));
        }
      } else {
        const unlocked = flat.filter(
          (item) => completedSet.has(item.lesson.id) || item.lesson.id === activeId
        );
        candidates = unlocked.length >= 3 ? unlocked : flat.slice(0, 6);
        scopeLabel = "Sprint: Review";
        selectionReason = "No weak topics recorded yet — sprinting across your active lessons.";
        for (const c of candidates) topicWeights.set(c.lesson.id, 1.0);
      }
    } else {
      const unlocked = flat.filter(
        (item) => completedSet.has(item.lesson.id) || item.lesson.id === activeId
      );
      candidates = unlocked.length >= 3 ? unlocked : flat.slice(0, 6);
      scopeLabel = "Sprint";
      selectionReason =
        completedSet.size > 0
          ? `Rapid sprint from your ${completedSet.size} completed lessons and current topic.`
          : "Rapid Python sprint starting with basics, variables, and logic.";
      for (const c of candidates) topicWeights.set(c.lesson.id, 1.0);
    }
  } else {
    const unlocked = flat.filter(
      (item) => completedSet.has(item.lesson.id) || item.lesson.id === activeId
    );
    const maxUnlockedIdx = unlocked.reduce(
      (max, item) => Math.max(max, item.globalIndex),
      0
    );
    const nextUp = flat[maxUnlockedIdx + 1];

    if (completedSet.size === 0) {
      const mod1 = flat.filter((item) => item.module.order === 1);
      candidates = [...mod1];
      if (!candidates.some((c) => c.lesson.id === activeId)) {
        const activeItem = flat.find((item) => item.lesson.id === activeId);
        if (activeItem) candidates.push(activeItem);
      }
      scopeLabel = "Starter Mix";
      selectionReason = "Starts with Module 1 basics and your current lesson.";
      for (const c of candidates) {
        topicWeights.set(c.lesson.id, c.lesson.id === activeId ? 1.8 : 1.0);
      }
    } else {
      const scored = unlocked.map((item) => {
        const rec = masteryMap[item.lesson.id];
        let weight = 1;
        if (item.lesson.id === activeId) weight += 2.2;
        if (!rec || rec.attempts === 0) weight += 1.6;
        else {
          const acc = rec.correct / rec.attempts;
          if (acc < 0.7) weight += 2.5;
          else if (acc < 0.9) weight += 1.2;
        }
        return { item, weight };
      });
      scored.sort((a, b) => b.weight - a.weight);
      candidates = scored.map((s) => s.item);
      for (const s of scored) topicWeights.set(s.item.lesson.id, s.weight);
      if (nextUp && !candidates.some((c) => c.lesson.id === nextUp.lesson.id)) {
        candidates.push(nextUp);
        topicWeights.set(nextUp.lesson.id, 1.1);
      }
      scopeLabel = "Recommended";
      selectionReason = `Weighted across your ${completedSet.size} finished lesson${
        completedSet.size === 1 ? "" : "s"
      }, active topic, and past quiz accuracy.`;
    }
  }

  // Optional difficulty filter if user explicitly locks a single level
  if (difficulty === "beginner") {
    const filtered = candidates.filter(
      (c) => (c.lesson.difficulty || "beginner") === "beginner"
    );
    if (filtered.length > 0) candidates = filtered;
  } else if (difficulty === "intermediate") {
    const filtered = candidates.filter(
      (c) => c.lesson.difficulty === "intermediate"
    );
    if (filtered.length > 0) candidates = filtered;
  }

  // Assemble combined question pool across all candidate lessons
  const rawPool: DynamicQuizQuestion[] = [];
  const seenLessonIds = new Set<string>();
  const prefDiff =
    difficulty === "beginner"
      ? "beginner"
      : difficulty === "intermediate"
      ? "intermediate"
      : difficulty === "advanced"
      ? "advanced"
      : undefined;

  for (const c of candidates) {
    if (seenLessonIds.has(c.lesson.id)) continue;
    seenLessonIds.add(c.lesson.id);

    const procedural = generateTopicPool(
      c.lesson.id,
      c.lesson.title,
      { id: c.module.id, title: c.module.title },
      100,
      prefDiff
    );
    const currMcqs = extractCurriculumMcqs(c.lesson, c.module);
    rawPool.push(...currMcqs, ...procedural);
  }

  let combinedPool = rawPool;
  if (questionTypes && questionTypes.length > 0) {
    const allowed = new Set(questionTypes);
    const filteredByType = rawPool.filter((q) => allowed.has(q.type));
    if (filteredByType.length > 0) {
      combinedPool = filteredByType;
    }
  }

  // Build recent history lookup (oldest -> most recent, merging quiz state array + stored array)
  const storedRecent = loadRecentQuizQuestions();
  const recentHistory =
    recentQuestionSignatures && recentQuestionSignatures.length > 0
      ? recentQuestionSignatures
      : storedRecent;

  const recentIndexMap = new Map<string, number>();
  recentHistory.forEach((sig, i) => {
    recentIndexMap.set(sig, i);
  });

  const ctx: SelectionContext = {
    recentHistory: [...recentHistory],
    recentIndexMap,
    sessionSeen: new Set<string>(),
    conceptCounts: new Map<string, number>(),
    lessonCounts: new Map<string, number>(),
    typeCounts: new Map<string, number>(),
    topicWeights,
    masteryMap,
    difficultyPref: difficulty,
    multiTopic: seenLessonIds.size > 1,
    prevQuestion: null,
  };

  const questions: DynamicQuizQuestion[] = [];
  const selectedSignatures: string[] = [];

  for (let step = 0; step < count; step++) {
    const picked = selectWeightedCandidate(combinedPool, ctx);
    if (!picked) break;

    const sig = getQuestionSignature(picked);
    questions.push(picked);
    selectedSignatures.push(sig);

    ctx.sessionSeen.add(sig);
    const conceptKey = `${picked.lessonId}::${picked.conceptTag || "general"}`;
    ctx.conceptCounts.set(conceptKey, (ctx.conceptCounts.get(conceptKey) || 0) + 1);
    ctx.lessonCounts.set(picked.lessonId, (ctx.lessonCounts.get(picked.lessonId) || 0) + 1);
    ctx.typeCounts.set(picked.type, (ctx.typeCounts.get(picked.type) || 0) + 1);
    ctx.prevQuestion = picked;
  }

  if (markAsSeen && selectedSignatures.length > 0) {
    appendRecentQuizQuestions(recentHistory, selectedSignatures);
  }

  const targetLessonIds = Array.from(
    new Set(questions.map((q) => q.lessonId))
  );

  return {
    questions,
    scopeLabel,
    selectionReason,
    targetLessonIds,
    selectedSignatures,
  };
}
