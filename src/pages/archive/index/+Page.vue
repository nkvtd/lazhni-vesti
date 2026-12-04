<template>
  <div class="mx-auto w-full max-w-3xl">
  <h1 class="font-display text-3xl font-black tracking-tight text-ink">Архива</h1>
  <p class="mt-1 text-sm text-ink-soft">Изминати предизвици — играте за забава или со Time Machine.</p>

  <div class="card mt-6 p-4 sm:p-5">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="font-display text-xl font-bold">Активност за 12 месеци</h2>
    </div>
    <ActivityHeatmap class="mt-3" :items="data.items" :today="data.today" />
  </div>

  <div v-if="!archiveItems.length" class="card mt-6 p-8 text-center text-sm font-bold text-ink-soft">
    Сè уште нема архивирани предизвици.
  </div>

  <ul v-else class="mt-6 divide-y-2 divide-ink/10 rounded-xl border-2 border-ink bg-card shadow-hard">
    <li v-for="item in archiveItems" :key="item.id">
      <a :href="`/archive/${item.playDate}`" class="flex items-center justify-between gap-3 px-4 py-3 hover:bg-accent-soft/50">
        <span class="min-w-0">
          <span class="block text-sm font-bold text-ink">{{ formatMkDate(item.playDate) }}</span>
          <span class="block truncate text-xs text-ink-soft">{{ item.sourceName }} · {{ item.blanksCount }} збора</span>
        </span>
        <span v-if="item.completed && item.usedTimeMachine" class="chip shrink-0 border-[#1c1b18] bg-amber-400 text-[#1c1b18] shadow-hard-sm">Time Machine · {{ item.score }} п.</span>
        <span v-else-if="item.completed && (item.score ?? 0) > 0" class="chip shrink-0 border-ink bg-accent text-white shadow-hard-sm dark:text-[#1c1b18]">Решено · {{ item.score }} п.</span>
        <span v-else-if="item.completed" class="chip shrink-0">Не е решено · {{ item.score ?? 0 }} п.</span>
        <span v-else-if="item.canUseTimeMachine" class="chip shrink-0 border-[#1c1b18] bg-amber-400 text-[#1c1b18] shadow-hard-sm">Time Machine</span>
        <span v-else class="chip shrink-0">Неиграно</span>
      </a>
    </li>
  </ul>
  </div>
</template>

<script setup lang="ts">
import { useData } from "vike-vue/useData";
import { computed } from "vue";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import ActivityHeatmap from "../../../components/archive/ActivityHeatmap.vue";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import { formatMkDate } from "../../../utils/format";
import type { Data } from "./+data";

const data = useData<Data>();
const archiveItems = computed(() =>
    data.items.filter((i) => i.playDate < data.today),
);
</script>
