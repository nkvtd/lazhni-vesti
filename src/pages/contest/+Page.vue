<template>
  <div class="mx-auto w-full max-w-3xl">
    <h1 class="font-display text-3xl font-black tracking-tight text-ink">Неделен натпревар</h1>

    <p v-if="!data.contest" class="card mt-6 p-6 text-center text-sm text-ink-soft">
      Сè уште нема закажан неделен натпревар. Вратете се подоцна.
    </p>

    <template v-else>
      <div class="card mt-4 p-5">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="font-display text-xl font-black text-ink">{{ data.contest.title }}</h2>
          <span class="chip">{{ data.contest.roundsCount }} наслови · {{ Math.round(data.contest.durationSeconds / 60) }} мин</span>
        </div>
        <p class="mt-1 text-sm text-ink-soft">
          {{ formatMkDateTime(data.contest.startsAtIso) }}
          →
          {{ formatMkDateTime(data.contest.endsAtIso) }}
        </p>
        <p class="mt-2 text-sm font-medium text-ink">{{ data.contest.roundsCount }} наслови · брзинско решавање · +15s казна за грешка</p>
      </div>

      <div v-if="!run" class="card mt-4 p-5">
        <p v-if="data.status === 'upcoming'" class="text-sm text-ink-soft">
          Натпреварот започнува на {{ formatMkDateTime(data.contest.startsAtIso) }}.
        </p>
        <p v-else-if="data.status === 'finished'" class="text-sm font-bold text-ink">Натпреварот е завршен.</p>
        <button v-else-if="pageContext.user" type="button" class="btn btn-primary" :disabled="isBusy" @click="startContest">
          Започни натпревар
        </button>
        <a v-else href="/login?redirect=/contest" class="btn btn-primary">Најави се за натпревар</a>
        <p v-if="error" role="alert" class="mt-2 text-sm font-medium text-wrong">{{ error }}</p>
      </div>

      <div v-else-if="!finishedRun" class="card mt-4 overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#1c1b18] bg-[#1c1b18] px-4 py-2.5 text-[#f8f1e4]">
          <span class="font-display text-lg font-black tabular-nums" aria-label="Преостанато време">{{ timeLabel }}</span>
          <span class="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span class="rounded-md border-2 border-[#f8f1e4] px-2 py-0.5 tabular-nums">Вкупно: {{ run.totalScore }}</span>
            <span class="rounded-md border-2 border-[#f8f1e4]/40 px-2 py-0.5">
              Рунда {{ run.roundIndex + 1 }}/{{ run.totalRounds }} · {{ run.roundScore }} п.
            </span>
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 border-b-2 border-ink/10 bg-accent-soft/40 px-4 py-2">
          <span
            v-for="i in run.totalRounds"
            :key="i"
            class="flex size-6 items-center justify-center rounded-md text-xs font-bold"
            :class="pillClass(i - 1)"
          >{{ i }}</span>
        </div>

        <div class="p-5 sm:p-6">
          <p v-if="expired" class="mb-3 text-sm font-bold text-wrong">Времето истече.</p>
          <details v-if="run.round?.eventContext" class="group mb-5 rounded-md border-2 border-ink/15 bg-accent-soft/40">
            <summary class="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <span class="flex items-center gap-2 text-sm font-bold text-ink">Што се случи?</span>
              <span class="chip border-ink/15 bg-card">Без казна</span>
            </summary>
            <p class="border-t-2 border-ink/10 px-3 py-2 text-sm text-ink-soft">{{ run.round?.eventContext }}</p>
          </details>
          <HeadlineBoard
            v-if="boardChallenge"
            :key="run.roundIndex"
            :challenge="boardChallenge"
            :segments="segments"
            :busy="isBusy || expired"
            @guess="onGuess"
            @focus="(i) => (activeBlank = i)"
          />

          <div v-if="activeBlankObj" class="mt-5 rounded-md border-2 border-ink/15 bg-card p-3">
            <p class="text-sm italic text-ink-soft">„{{ activeBlankObj.hint }}“</p>

            <div v-if="activeBlankObj.options" class="mt-3 flex flex-wrap gap-2">
              <button
                v-for="opt in activeBlankObj.options"
                :key="opt"
                type="button"
                class="btn btn-secondary btn-sm"
                :disabled="isBusy || expired"
                @click="onGuess(activeBlankObj.index, opt)"
              >{{ opt }}</button>
            </div>

            <p v-if="autoAssistedBlank !== null && autoAssistedBlank === activeBlank" role="status" class="mt-2 text-sm text-ink-soft">
              Опциите се отклучени автоматски — без казна.
            </p>
          </div>

          <div class="mt-5 flex flex-wrap items-center justify-between gap-2 border-t-2 border-ink/10 pt-4">
            <p class="text-xs font-bold text-ink-soft">
              Напишете го зборот и притиснете <kbd class="rounded-md border-2 border-ink bg-card px-1 font-sans shadow-hard-sm">Enter</kbd>
              · решени {{ solvedCount }}/{{ run.round?.blanks.length ?? 0 }}
            </p>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                :disabled="isBusy || expired || !canRevealLetter"
                @click="onRevealLetter"
              >Откриј буква −{{ LETTER_PENALTY }}</button>
              <button
                v-if="activeBlankObj?.hasDecoys"
                type="button"
                class="btn btn-secondary btn-sm"
                :disabled="isBusy || expired || !canUnlockOptions"
                @click="onUnlockOptions(activeBlankObj.index, false)"
              >4 опции −{{ OPTIONS_PENALTY }}</button>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                :disabled="isBusy || expired || activeBlank === null"
                @click="submitActive"
              >Погоди</button>
            </div>
          </div>

          <p v-if="error" role="alert" class="mt-2 text-sm font-medium text-wrong">{{ error }}</p>
        </div>
      </div>

      <div v-else class="card mt-4 p-5">
        <h2 class="font-display text-lg font-black text-ink">Резултат</h2>
        <p class="mt-2 font-display text-4xl font-black tabular-nums text-ink">
          {{ run.totalScore }} <span class="text-base font-bold text-ink-soft">поени</span>
        </p>
        <p class="mt-1 text-sm text-ink-soft">{{ run.wrongGuessesCount }} грешки · казна +{{ run.wrongGuessesCount * 15 }}s</p>
      </div>

      <section class="mt-10">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink pb-2">
          <h2 class="font-display text-xl font-bold text-ink">Рангирање</h2>
          <select
            v-if="otherContests.length > 0"
            class="input w-auto"
            aria-label="Изберете натпревар"
            @change="onSelectStandings"
          >
            <option value="current">{{ data.contest.title }}</option>
            <option v-for="c in otherContests" :key="c.id" :value="c.id">{{ c.title }}</option>
          </select>
        </div>

        <p v-if="!standings.length" class="mt-4 text-sm text-ink-soft">Сè уште нема резултати за овој натпревар.</p>
        <table v-else class="mt-4 w-full border-2 border-ink bg-card text-sm shadow-hard">
          <thead>
            <tr class="border-b-2 border-[#1c1b18] bg-[#1c1b18] text-left text-xs uppercase tracking-wide text-[#f8f1e4]">
              <th class="px-3 py-2 font-bold">#</th>
              <th class="px-3 py-2 font-bold">Играч</th>
              <th class="px-3 py-2 text-right font-bold">Поени</th>
              <th class="px-3 py-2 text-right font-bold">Време (+казна)</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, index) in standings"
              :key="row.userId"
              class="border-b border-ink/10 last:border-0"
              :class="row.userId === pageContext.user?.id ? 'bg-accent-soft/70' : ''"
            >
              <td class="px-3 py-2">
                <span class="flex size-6 items-center justify-center rounded-md text-xs font-bold" :class="rankClass(index)">{{ index + 1 }}</span>
              </td>
              <td class="px-3 py-2">
                <span class="font-bold text-ink">{{ row.username }}</span>
                <span v-if="row.userId === pageContext.user?.id" class="chip ml-1">Вие</span>
              </td>
              <td class="px-3 py-2 text-right font-display font-black tabular-nums text-ink">{{ row.score }}</td>
              <td class="px-3 py-2 text-right text-xs text-ink-soft">
                {{ standingTime(row) }}
                <span v-if="row.penaltySeconds > 0">· +{{ row.penaltySeconds }}s</span>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useData } from "vike-vue/useData";
import { usePageContext } from "vike-vue/usePageContext";
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    watch,
} from "vue";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import HeadlineBoard from "../../components/game/HeadlineBoard.vue";
import type { ContestRunState } from "../../database/drizzle/queries/contests";
import { errMessage } from "../../utils/error";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import { formatMkDateTime } from "../../utils/format";
import {
    LETTER_PENALTY,
    type LetterFeedback,
    OPTIONS_PENALTY,
} from "../../utils/score";
import type { Data } from "./+data";
import {
    onContestGuess,
    onContestRevealLetter,
    onContestUnlockOptions,
    onGetContestStandings,
    onStartContest,
} from "./Contest.telefunc";

const data = useData<Data>();
const pageContext = usePageContext();

const run = ref<ContestRunState | null>(data.entry);
const standings = ref<Data["standings"]>(data.standings);
const activeBlank = ref<number | null>(null);
const feedbackByBlank = ref<Record<number, LetterFeedback[]>>({});
const isBusy = ref(false);
const error = ref<string | null>(null);
const autoAssistedBlank = ref<number | null>(null);
const remainingMs = ref<number | null>(null);
const showingCurrent = ref(true);

const autoAssistFired = new Set<number>();
const reloadedForExpiry = ref(false);
let clockOffsetMs = 0;
let tick: ReturnType<typeof setInterval> | undefined;

const finishedRun = computed(() =>
    Boolean(run.value && (run.value.finished || !run.value.round)),
);
const expired = computed(
    () => remainingMs.value !== null && remainingMs.value <= 0,
);
const timeLabel = computed(() => {
    const ms = remainingMs.value;
    if (ms === null) return "—";
    const total = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
});

const segments = computed(() => {
    const title = run.value?.round?.templateTitle;
    if (!title) return [];
    return title
        .split(/(\{\{\d+\}\})/g)
        .filter(Boolean)
        .map((part) => {
            const match = part.match(/^\{\{(\d+)\}\}$/);
            return match
                ? { isBlank: true as const, blankIndex: Number(match[1]) }
                : { isBlank: false as const, text: part };
        });
});

const displayBlanks = computed(() =>
    (run.value?.round?.blanks ?? []).map((blank) => ({
        ...blank,
        letterFeedback: feedbackByBlank.value[blank.index],
    })),
);

const boardChallenge = computed(() => {
    const round = run.value?.round;
    if (!round) return null;
    return {
        id: data.contest?.id ?? 0,
        playDate: data.contest?.startsAtIso.slice(0, 10) ?? "",
        sourceName: round.sourceName,
        templateTitle: round.templateTitle,
        blanks: displayBlanks.value,
    };
});

const activeBlankObj = computed(
    () =>
        run.value?.round?.blanks.find((b) => b.index === activeBlank.value) ??
        null,
);
const solvedCount = computed(
    () => run.value?.round?.blanks.filter((b) => b.solved).length ?? 0,
);
const canRevealLetter = computed(() => {
    const blank = activeBlankObj.value;
    return Boolean(
        blank &&
            !blank.solved &&
            (run.value?.roundScore ?? 0) > LETTER_PENALTY &&
            blank.revealedLetters.length < blank.answerLength,
    );
});
const canUnlockOptions = computed(() => {
    const blank = activeBlankObj.value;
    return Boolean(
        blank &&
            !blank.solved &&
            !blank.options &&
            (run.value?.roundScore ?? 0) > OPTIONS_PENALTY,
    );
});
const otherContests = computed(() =>
    data.pastContests.filter((c) => c.id !== data.contest?.id),
);

function pillClass(index: number): string {
    if (index < (run.value?.roundIndex ?? 0)) {
        return "border-2 border-ink bg-accent text-white dark:text-[#1c1b18]";
    }
    if (index === run.value?.roundIndex) {
        return "border-2 border-[#1c1b18] bg-[#1c1b18] text-[#f8f1e4]";
    }
    return "border-2 border-ink/20 text-ink-soft";
}

function rankClass(index: number): string {
    if (index === 0)
        return "border-2 border-[#1c1b18] bg-amber-400 text-[#1c1b18] shadow-hard-sm";
    if (index === 1)
        return "border-2 border-ink bg-ink/10 text-ink shadow-hard-sm";
    if (index === 2)
        return "border-2 border-[#1c1b18] bg-orange-300 text-[#1c1b18] shadow-hard-sm";
    return "border-transparent text-ink-soft";
}

function standingTime(row: Data["standings"][number]): string {
    if (row.finishedAt != null && row.elapsedSeconds !== null) {
        const s = row.elapsedSeconds;
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }
    return row.isExpired ? "истечено" : "во тек";
}

function syncRemaining() {
    remainingMs.value = run.value
        ? new Date(run.value.deadlineIso).getTime() -
          (Date.now() + clockOffsetMs)
        : null;
}

function focusActiveBlank() {
    const next = run.value?.round?.blanks.find((b) => !b.solved);
    if (!next) return;
    activeBlank.value = next.index;
    // biome-ignore lint/style/useVueNextTickPromise: callback form keeps focus logic local
    nextTick(() => {
        document
            .querySelector<HTMLInputElement>(
                `input[data-blank-index="${next.index}"]`,
            )
            ?.focus();
    });
}

async function refreshStandingsIfCurrent() {
    if (!data.contest || !showingCurrent.value) return;
    try {
        standings.value = await onGetContestStandings(data.contest.id);
    } catch {
        // Best-effort: standings re-render on the next page load.
    }
}

async function startContest() {
    if (!data.contest || isBusy.value) return;
    error.value = null;
    isBusy.value = true;
    try {
        const res = await onStartContest(data.contest.id);
        run.value = res.run;
        syncRemaining();
        focusActiveBlank();
    } catch (e) {
        error.value = errMessage(e);
    } finally {
        isBusy.value = false;
    }
}

async function onGuess(blankIndex: number, word: string) {
    if (!data.contest || isBusy.value || !word) return;
    error.value = null;
    isBusy.value = true;
    try {
        const res = await onContestGuess(data.contest.id, blankIndex, word);
        if (res.letterFeedback) {
            feedbackByBlank.value = {
                ...feedbackByBlank.value,
                [blankIndex]: res.letterFeedback,
            };
        }
        run.value = res.run;
        if (finishedRun.value) {
            await refreshStandingsIfCurrent();
        } else if (res.correct) {
            focusActiveBlank();
        }
    } catch (e) {
        error.value = errMessage(e);
    } finally {
        isBusy.value = false;
    }
}

async function onRevealLetter() {
    if (!data.contest || activeBlank.value === null || isBusy.value) return;
    const blankIndex = activeBlank.value;
    error.value = null;
    isBusy.value = true;
    try {
        const res = await onContestRevealLetter(data.contest.id, blankIndex);
        run.value = res.run;
        const remaining = { ...feedbackByBlank.value };
        delete remaining[blankIndex];
        feedbackByBlank.value = remaining;
        if (finishedRun.value) await refreshStandingsIfCurrent();
    } catch (e) {
        error.value = errMessage(e);
    } finally {
        isBusy.value = false;
    }
}

function submitActive() {
    if (activeBlank.value === null) return;
    const input = document.querySelector<HTMLInputElement>(
        `input[data-blank-index="${activeBlank.value}"]`,
    );
    onGuess(activeBlank.value, input?.value.trim() ?? "");
}

async function onUnlockOptions(blankIndex: number, autoAssist = false) {
    if (!data.contest || isBusy.value) return;
    error.value = null;
    isBusy.value = true;
    try {
        const res = await onContestUnlockOptions(
            data.contest.id,
            blankIndex,
            autoAssist,
        );
        run.value = res.run;
        if (autoAssist) autoAssistedBlank.value = blankIndex;
        if (finishedRun.value) await refreshStandingsIfCurrent();
    } catch (e) {
        error.value = errMessage(e);
    } finally {
        isBusy.value = false;
    }
}

async function onSelectStandings(event: Event) {
    const value = (event.target as HTMLSelectElement).value;
    error.value = null;
    try {
        if (value === "current") {
            showingCurrent.value = true;
            if (data.contest) {
                standings.value = await onGetContestStandings(data.contest.id);
            }
            return;
        }
        showingCurrent.value = false;
        standings.value = await onGetContestStandings(Number(value));
    } catch (e) {
        error.value = errMessage(e);
    }
}

onMounted(() => {
    clockOffsetMs = new Date(data.serverNowIso).getTime() - Date.now();
    syncRemaining();
    tick = setInterval(syncRemaining, 1000);
    if (run.value && !finishedRun.value) focusActiveBlank();
});

onBeforeUnmount(() => clearInterval(tick));

watch(
    () => run.value?.roundIndex,
    () => {
        feedbackByBlank.value = {};
        autoAssistFired.clear();
        autoAssistedBlank.value = null;
        focusActiveBlank();
    },
);

watch(expired, (isExpired) => {
    if (
        isExpired &&
        run.value &&
        !finishedRun.value &&
        !reloadedForExpiry.value
    ) {
        reloadedForExpiry.value = true;
        const key = `lv_contest_expired_${run.value.contestId}_${run.value.deadlineIso}`;
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
        window.location.reload();
    }
});

watch(
    () =>
        [
            activeBlank.value,
            activeBlankObj.value?.wrongAttempts,
            isBusy.value,
        ] as const,
    async () => {
        const blank = activeBlankObj.value;
        if (
            !run.value ||
            finishedRun.value ||
            isBusy.value ||
            expired.value ||
            !blank ||
            blank.solved ||
            !blank.hasDecoys ||
            blank.options ||
            blank.wrongAttempts < 3 ||
            autoAssistFired.has(blank.index)
        ) {
            return;
        }
        autoAssistFired.add(blank.index);
        await onUnlockOptions(blank.index, true);
    },
);
</script>
