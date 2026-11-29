<template>
  <h1 class="font-display text-3xl font-black tracking-tight text-ink">Админ</h1>
  <p class="mt-1 text-sm text-ink-soft">Редакција на вести и закажување предизвици · {{ formatMkDate(data.today) }}</p>

  <p v-if="pageError" role="alert" class="mt-4 text-sm font-medium text-wrong">{{ pageError }}</p>
  <p v-if="scrapeNotice" class="mt-4 text-sm text-accent-strong">{{ scrapeNotice }}</p>

  <section class="mt-6">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink pb-2">
      <h2 class="font-display text-xl font-bold">Ред за објава</h2>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn btn-secondary btn-sm" :disabled="scrapeBusy" @click="scrape">Повлечи вести</button>
        <button type="button" class="btn btn-primary btn-sm" @click="openEditor(null)">Нова вест</button>
      </div>
    </div>

    <input
      v-model="searchQuery"
      type="search"
      class="input mt-3"
      placeholder="Пребарај по наслов, извор или клучен збор…"
      aria-label="Пребарај вести"
    />

    <ul v-if="staged.length" class="mt-4 divide-y divide-ink/10 rounded-lg border border-ink/10 bg-card shadow-sm">
      <StagedArticleRow
        v-for="a in staged"
        :key="a.id"
        :article="a"
        :busy="actionBusy"
        @edit="openEditor(a)"
        @delete="onRowDelete(a)"
      />
    </ul>
    <p v-else class="card mt-4 p-6 text-center text-sm text-ink-soft">
      Нема вести во редот. Повлечете вести или додадете нови рачно.
    </p>
  </section>

  <section class="mt-10">
    <h2 class="border-b-2 border-ink pb-1 font-display text-xl font-bold">Закажани и објавени предизвици</h2>
    <p v-if="!upcoming.length" class="mt-4 text-sm text-ink-soft">Сè уште нема закажани предизвици.</p>
    <ul v-else class="mt-4 divide-y divide-ink/10 rounded-lg border border-ink/10 bg-card shadow-sm">
      <li v-for="c in upcoming" :key="c.id" class="px-4 py-2">
        <details class="group">
          <summary class="flex cursor-pointer list-none items-center justify-between gap-3 py-1 [&::-webkit-details-marker]:hidden">
            <span class="min-w-0">
              <span class="block text-sm font-medium text-ink">{{ formatMkDate(c.playDate) }} · {{ c.sourceName }}</span>
              <span class="block truncate text-xs text-ink-soft">{{ c.originalTitle }}</span>
            </span>
            <span class="chip shrink-0">{{ c.blanks.length }} збора</span>
          </summary>
          <div class="mt-2 space-y-1 border-t-2 border-ink/10 pt-2 text-xs text-ink-soft">
            <p><span class="font-bold text-ink">Шаблон:</span> {{ c.templateTitle }}</p>
            <p>
              <span class="font-bold text-ink">Извор:</span>
              <a :href="c.sourceUrl" target="_blank" rel="noopener noreferrer" class="text-accent hover:text-accent-strong">{{ c.sourceUrl }}</a>
            </p>
            <p v-for="b in c.blanks" :key="b.index" class="flex flex-wrap gap-2">
              <span class="chip">Збор {{ b.index + 1 }}</span>
              <span class="font-bold text-ink">{{ b.answer }}</span>
              <span>— {{ b.hint }}</span>
            </p>
          </div>
        </details>
      </li>
    </ul>
  </section>

  <section class="mt-10">
    <h2 class="border-b-2 border-ink pb-1 font-display text-xl font-bold">Неделни натпревари</h2>

    <div class="card mt-4 space-y-3 p-4">
      <div>
        <label class="label" for="contest-title">Наслов</label>
        <input id="contest-title" v-model="contestForm.title" type="text" class="input" placeholder="Натпревар на неделата" />
      </div>
      <div class="grid gap-3 sm:grid-cols-3">
        <div>
          <label class="label" for="contest-start">Почеток</label>
          <input id="contest-start" v-model="contestForm.startsAt" type="datetime-local" class="input" />
        </div>
        <div>
          <label class="label" for="contest-end">Крај</label>
          <input id="contest-end" v-model="contestForm.endsAt" type="datetime-local" class="input" />
        </div>
        <div>
          <label class="label" for="contest-duration">Времетраење (s)</label>
          <input id="contest-duration" v-model.number="contestForm.durationSeconds" type="number" min="60" step="60" class="input" />
        </div>
      </div>
      <div>
        <p class="label">Наслови (2–5) · избрани: {{ contestForm.articleIds.length }}</p>
        <ul v-if="eligibleStaged.length" class="max-h-64 space-y-1 overflow-y-auto rounded-md border border-ink/10 p-2">
          <li v-for="a in eligibleStaged" :key="a.id">
            <label class="flex items-start gap-2 text-sm text-ink">
              <input
                v-model="contestForm.articleIds"
                type="checkbox"
                :value="a.id"
                :disabled="!contestForm.articleIds.includes(a.id) && contestForm.articleIds.length >= 5"
                class="mt-0.5"
              />
              <span class="min-w-0">
                <span class="block truncate font-medium">{{ a.originalTitle }}</span>
                <span class="block text-xs text-ink-soft">{{ a.sourceName }}</span>
              </span>
            </label>
          </li>
        </ul>
        <p v-else class="text-sm text-ink-soft">Нема вести со валиден AI предлог.</p>
      </div>
      <p v-if="contestError" role="alert" class="text-sm font-medium text-wrong">{{ contestError }}</p>
      <p v-if="contestNotice" class="text-sm text-accent-strong">{{ contestNotice }}</p>
      <button type="button" class="btn btn-primary btn-sm" :disabled="contestBusy" @click="publishContest">Објави натпревар</button>
    </div>

    <ul v-if="contests.length" class="mt-4 divide-y divide-ink/10 rounded-lg border border-ink/10 bg-card shadow-sm">
      <li v-for="c in contests" :key="c.id" class="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
        <span class="min-w-0">
          <span class="block truncate font-medium text-ink">{{ c.title }}</span>
          <span class="block text-xs text-ink-soft">{{ formatMkDateTime(c.startsAt) }} → {{ formatMkDateTime(c.endsAt) }}</span>
        </span>
        <span class="chip shrink-0">{{ c.durationSeconds }}s · {{ c.roundsCount }} наслови</span>
      </li>
    </ul>
  </section>

  <ChallengeEditorModal
    :article="editorArticle"
    :today="data.today"
    :open="editorOpen"
    @close="editorOpen = false"
    @saved="onEditorSaved"
    @published="onEditorPublished"
  />
</template>

<script setup lang="ts">
import { useData } from "vike-vue/useData";
import { computed, onBeforeUnmount, ref, watch } from "vue";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import ChallengeEditorModal from "../../components/admin/ChallengeEditorModal.vue";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import StagedArticleRow from "../../components/admin/StagedArticleRow.vue";
import { errMessage } from "../../utils/error";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import { formatMkDate, formatMkDateTime } from "../../utils/format";
import type { Data } from "./+data";
import {
    onCreateWeeklyContest,
    onDeleteStagedArticle,
    onSearchStagedArticles,
    onTriggerScrape,
} from "./Admin.telefunc";

type Staged = Data["stagedArticles"][number];
type Upcoming = Data["upcomingChallenges"][number];

const data = useData<Data>();
const staged = ref<Staged[]>(data.stagedArticles);
const upcoming = ref<Upcoming[]>(data.upcomingChallenges);
const contests = ref<Data["contests"]>(data.contests);
const searchQuery = ref("");
const pageError = ref<string | null>(null);
const scrapeBusy = ref(false);
const actionBusy = ref(false);
const scrapeNotice = ref<string | null>(null);
const editorOpen = ref(false);
const editorArticle = ref<Staged | null>(null);

const contestForm = ref({
    title: "",
    startsAt: "",
    endsAt: "",
    durationSeconds: 600,
    articleIds: [] as number[],
});
const contestBusy = ref(false);
const contestError = ref<string | null>(null);
const contestNotice = ref<string | null>(null);

const eligibleStaged = computed(() =>
    staged.value.filter(
        (a) => a.aiSuggestion?.templateTitle && a.aiSuggestion.blanks?.length,
    ),
);

let searchTimer: ReturnType<typeof setTimeout> | undefined;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
let searchSeq = 0;

async function runSearch() {
    pageError.value = null;
    const seq = ++searchSeq;
    try {
        const results = await onSearchStagedArticles(searchQuery.value);
        if (seq === searchSeq) staged.value = results;
    } catch (e) {
        if (seq === searchSeq) pageError.value = errMessage(e);
    }
}

watch(searchQuery, () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 300);
});

async function scrape() {
    pageError.value = null;
    scrapeBusy.value = true;
    try {
        const { inserted } = await onTriggerScrape();
        scrapeNotice.value =
            inserted > 0
                ? `Повлекувани нови вести: ${inserted}`
                : "Нема нови вести.";
        clearTimeout(noticeTimer);
        noticeTimer = setTimeout(() => {
            scrapeNotice.value = null;
        }, 5000);
        staged.value = await onSearchStagedArticles(searchQuery.value);
    } catch (e) {
        pageError.value = errMessage(e);
    } finally {
        scrapeBusy.value = false;
    }
}

async function onRowDelete(article: Staged) {
    pageError.value = null;
    actionBusy.value = true;
    try {
        await onDeleteStagedArticle(article.id);
        staged.value = staged.value.filter((a) => a.id !== article.id);
    } catch (e) {
        pageError.value = errMessage(e);
    } finally {
        actionBusy.value = false;
    }
}

function openEditor(article: Staged | null) {
    editorArticle.value = article;
    editorOpen.value = true;
}

function onEditorSaved(updated: Staged) {
    if (staged.value.some((a) => a.id === updated.id)) {
        staged.value = staged.value.map((a) =>
            a.id === updated.id ? updated : a,
        );
    } else {
        staged.value = [updated, ...staged.value];
    }
}

function onEditorPublished(challenge: Upcoming) {
    upcoming.value = [...upcoming.value, challenge].sort((a, b) =>
        a.playDate.localeCompare(b.playDate),
    );
    if (challenge.stagedArticleId != null) {
        staged.value = staged.value.filter(
            (a) => a.id !== challenge.stagedArticleId,
        );
    }
}

async function publishContest() {
    contestError.value = null;
    contestNotice.value = null;
    if (!contestForm.value.startsAt || !contestForm.value.endsAt) {
        contestError.value = "Внесете почеток и крај на натпреварот.";
        return;
    }
    if (
        contestForm.value.articleIds.length < 2 ||
        contestForm.value.articleIds.length > 5
    ) {
        contestError.value = "Изберете 2–5 наслови.";
        return;
    }
    contestBusy.value = true;
    try {
        const created = await onCreateWeeklyContest({
            title: contestForm.value.title,
            startsAt: new Date(contestForm.value.startsAt).toISOString(),
            endsAt: new Date(contestForm.value.endsAt).toISOString(),
            durationSeconds: Number(contestForm.value.durationSeconds) || 600,
            articleIds: contestForm.value.articleIds,
        });
        contests.value = [
            { ...created, roundsCount: created.rounds.length },
            ...contests.value,
        ];
        contestNotice.value = "Натпреварот е објавен.";
        contestForm.value = {
            title: "",
            startsAt: "",
            endsAt: "",
            durationSeconds: 600,
            articleIds: [],
        };
    } catch (e) {
        contestError.value = errMessage(e);
    } finally {
        contestBusy.value = false;
    }
}

onBeforeUnmount(() => {
    clearTimeout(searchTimer);
    clearTimeout(noticeTimer);
});
</script>
