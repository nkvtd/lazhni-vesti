<template>
  <div class="mx-auto w-full max-w-xl">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <a :href="backHref" class="text-sm text-ink-soft hover:text-ink">← Назад кон играта</a>
      <p class="text-xs font-semibold uppercase tracking-[0.25em] text-accent-strong">{{ formatMkDate(challenge.playDate) }}</p>
    </div>

    <section class="card mt-3 p-5">
      <p class="label">Насловот што го решивте</p>
      <h1 class="font-display text-xl font-black leading-snug text-ink">{{ challenge.originalTitle }}</h1>
      <template v-if="challenge.eventContext">
        <p class="label mt-3">Што се случи?</p>
        <p class="text-sm text-ink-soft">{{ challenge.eventContext }}</p>
      </template>
    </section>

    <section v-if="hasQuiz" class="card mt-4 p-5">
      <div class="flex items-start justify-between gap-2">
        <h2 class="font-display text-lg font-black leading-snug text-ink">Што навистина пишува во текстот?</h2>
        <span class="chip shrink-0 border-accent/40 bg-accent-soft font-semibold text-accent-strong">Без ризик · +150</span>
      </div>

      <div class="mt-3 grid grid-cols-1 gap-2">
        <button
          v-for="(summary, i) in reality?.summaries ?? []"
          :key="i"
          type="button"
          class="btn justify-start text-left leading-snug"
          :class="optionClass(i)"
          :disabled="submitting || result !== null"
          @click="answer(i)"
        >
          <span class="flex min-w-0 items-start gap-2">
            <span class="inline-flex size-6 shrink-0 items-center justify-center rounded-sm border-2 border-current text-xs font-black" aria-hidden="true">{{ LETTERS[i] }}</span>
            <span class="min-w-0">{{ summary }}</span>
          </span>
          <span v-if="optionMark(i)" class="ml-auto shrink-0 font-black" aria-hidden="true">{{ optionMark(i) }}</span>
        </button>
      </div>

      <p
        v-if="result"
        role="status"
        class="mt-3 rounded-md border-2 border-ink px-3 py-2 text-sm font-bold text-white"
        :class="result.correct ? 'bg-accent text-white dark:text-[#1c1b18]' : 'bg-wrong text-white dark:text-[#1c1b18]'"
      >
        {{ result.correct ? "Точно! +150 поени." : "Не е точниот опис — вистинскиот е обележан. +0" }}
      </p>

      <p v-if="error" role="alert" class="mt-2 text-sm font-medium text-wrong">{{ error }}</p>
    </section>

    <div v-else class="card mt-4 p-5">
      <p class="text-sm text-ink-soft">Овој предизвик нема дел 2.</p>
    </div>

    <section v-if="reality && result" class="card mt-4 p-5">
      <template v-if="technique">
        <div class="rounded-lg border-2 border-ink bg-accent-soft/60 p-4">
          <p class="label">Техника</p>
          <h2 class="font-display text-lg font-black text-ink">{{ technique.id }}</h2>
          <p class="mt-1 text-sm text-ink-soft">{{ technique.definition }}</p>

          <p class="label mt-3">Како да го препознаеш?</p>
          <ul class="mt-1 space-y-1 text-sm text-ink-soft">
            <li v-for="sign in technique.signs" :key="sign" class="flex items-start gap-1.5">
              <BadgeIcon icon="check" class="mt-0.5 size-4 shrink-0 text-accent" />
              <span>{{ sign }}</span>
            </li>
          </ul>
        </div>
      </template>

      <p class="label mt-3">Во денешната вест:</p>
      <p class="mt-1 text-sm text-ink">{{ reality.summaries[correctIndex ?? 0] }}</p>
      <a
        v-if="challenge.sourceUrl"
        :href="challenge.sourceUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="mt-2 inline-flex items-center gap-1.5 font-bold text-accent underline decoration-2 underline-offset-4 hover:text-accent-strong break-all"
      >
        Извор: {{ challenge.sourceName }}
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 shrink-0" aria-hidden="true"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
      </a>
    </section>

    <section v-if="!hasQuiz || result" class="card mt-4 p-5">
      <h2 class="font-display text-lg font-black text-ink">Завршено</h2>

      <p v-if="!isArchive && stats" class="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
        Денес {{ stats.solveRate }}% го решија · просек {{ stats.averageScore }} п.
        <span class="chip shrink-0">{{ stats.completedSessions }} решени</span>
      </p>

      <button type="button" class="btn btn-primary mt-4 w-full" :disabled="copied" @click="copyResult">
        {{ copied ? "Копирано!" : "Сподели резултат" }}
      </button>
      <p v-if="copyFailed" role="alert" class="mt-2 text-sm font-medium text-wrong">Копирањето не успеа — обидете се рачно.</p>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span
          v-if="(pageContext.user?.currentStreak ?? 0) > 0"
          class="chip border-[#1c1b18] bg-amber-400 text-[#1c1b18]"
        >
          <BadgeIcon icon="fire" class="size-3.5" />
          {{ pageContext.user?.currentStreak }} дена
        </span>
        <button type="button" class="btn btn-secondary btn-sm" @click="goHome">Дома →</button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { usePageContext } from "vike-vue/usePageContext";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import type { ClientChallenge } from "../../composables/useGameSession";
import {
    onGetCommunityStats,
    onSubmitRealityCheck,
} from "../../pages/index/Game.telefunc";
import { errMessage } from "../../utils/error";
import { formatMkDate } from "../../utils/format";
import { getTechnique } from "../../utils/mediaLiteracy";
import { PHASE2_BONUS } from "../../utils/score";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import BadgeIcon from "../ui/BadgeIcon.vue";

const { challenge, isArchive = false } = defineProps<{
    challenge: ClientChallenge;
    isArchive?: boolean;
}>();

const pageContext = usePageContext();

const LETTERS = ["A", "B", "C", "D"];

const reality = computed(() => challenge.realityCheck ?? null);
const hasQuiz = computed(() =>
    Boolean(reality.value && reality.value.summaries.length > 0),
);
const backHref = computed(() =>
    isArchive ? `/archive/${challenge.playDate}` : "/play",
);

const error = ref<string | null>(null);
const submitting = ref(false);
const copied = ref(false);
const copyFailed = ref(false);
const stats = ref<Awaited<ReturnType<typeof onGetCommunityStats>>>(null);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;
let copyFailedTimer: ReturnType<typeof setTimeout> | undefined;

type Result = { picked: number | null; correct: boolean };

const result = ref<Result | null>(
    challenge.realityChoiceIndex === null
        ? null
        : {
              picked: challenge.realityChoiceIndex,
              correct: Boolean(challenge.realityCorrect),
          },
);

const correctIndex = ref<number | null>(
    challenge.realityCheck?.correctIndex ?? null,
);
const techniqueIdNow = ref<string | null>(challenge.techniqueId ?? null);
const technique = computed(() => getTechnique(techniqueIdNow.value));

const assistedIndices = computed(
    () =>
        new Set([
            ...challenge.usedLifelinesOptions,
            ...(challenge.usedLifelinesFreeAssists ?? []),
        ]),
);

function optionClass(i: number) {
    if (!result.value) return "btn-secondary";
    if (i === correctIndex.value)
        return "border-accent bg-accent text-white dark:text-[#1c1b18]";
    if (i === result.value.picked) {
        return "border-wrong bg-wrong/10 text-wrong hover:bg-wrong/10 dark:text-[#ee8d7d]";
    }
    return "btn-secondary opacity-70";
}

function optionMark(i: number) {
    if (!result.value) return "";
    if (i === correctIndex.value) return "✓";
    return i === result.value.picked ? "✕" : "";
}

async function answer(i: number) {
    if (result.value || submitting.value || !reality.value) return;
    error.value = null;
    submitting.value = true;
    try {
        const res = await onSubmitRealityCheck(challenge.id, i);
        correctIndex.value = res.correctIndex;
        techniqueIdNow.value = res.techniqueId;
        result.value = { picked: i, correct: res.correct };
    } catch (e) {
        error.value = errMessage(e);
    } finally {
        submitting.value = false;
    }
}

function goHome() {
    window.location.href = "/";
}

async function copyResult() {
    const squares = challenge.blanks
        .map((b) =>
            !b.solved ? "🟥" : assistedIndices.value.has(b.index) ? "🟨" : "🟩",
        )
        .join(" ");
    const parts = [
        `📰 Лажни вести? · ${formatMkDate(challenge.playDate)}`,
        squares,
    ];
    if (result.value?.correct && technique.value) {
        parts.push(`🎓 ${technique.value.id} ✓`);
    }
    const score =
        challenge.score +
        (result.value?.correct && challenge.realityChoiceIndex === null
            ? PHASE2_BONUS
            : 0);
    parts.push(`🏆 ${score}/1000`);
    const streak = pageContext.user?.currentStreak ?? 0;
    if (streak > 0) parts.push(`🔥 ${streak} дена`);
    try {
        await navigator.clipboard.writeText(parts.join(" · "));
        copied.value = true;
        copyFailed.value = false;
        clearTimeout(copiedTimer);
        copiedTimer = setTimeout(() => (copied.value = false), 2500);
    } catch {
        copyFailed.value = true;
        clearTimeout(copyFailedTimer);
        copyFailedTimer = setTimeout(() => (copyFailed.value = false), 2500);
    }
}

onMounted(() => {
    if (isArchive) return;
    onGetCommunityStats()
        .then((res) => {
            stats.value = res;
        })
        .catch(() => {
            // Community stats are decorative; hide on failure.
        });
});

onBeforeUnmount(() => {
    clearTimeout(copiedTimer);
    clearTimeout(copyFailedTimer);
});
</script>
