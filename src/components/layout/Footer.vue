<template>
  <footer class="mt-8 border-t-2 border-ink bg-paper">
    <div class="mx-auto w-full max-w-[1400px] px-4 py-6">
      <div class="rule-double" aria-hidden="true"></div>

      <div class="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-start sm:justify-between sm:gap-10">
        <!-- Brand block -->
        <div class="max-w-xs text-center sm:text-left">
          <img src="/assets/lv_logo.svg" alt="Лажни вести?" class="block h-7 w-auto dark:hidden" />
          <img src="/assets/lv_logo-dark.svg" alt="" aria-hidden="true" class="hidden h-7 w-auto dark:block" />
          <p class="mt-2 text-xs leading-relaxed text-ink-soft">Лажни вести? — сатира врз вистински наслови од македонските портали.</p>
        </div>

        <!-- Nav block -->
        <nav aria-label="Мени во подножје" class="grid grid-cols-2 gap-x-10 gap-y-2 text-center sm:text-left">
          <p class="col-span-2 mb-1 text-[11px] font-bold uppercase tracking-[0.15em] text-ink-soft/70">Навигација</p>
          <a href="/play" class="text-xs font-bold text-ink-soft hover:text-accent-strong">Игра</a>
          <a href="/contest" class="text-xs font-bold text-ink-soft hover:text-accent-strong">Натпревар</a>
          <a href="/archive" class="text-xs font-bold text-ink-soft hover:text-accent-strong">Архива</a>
          <a href="/leaderboard" class="text-xs font-bold text-ink-soft hover:text-accent-strong">Рангирање</a>
        </nav>
      </div>

      <div class="mt-6 border-t border-ink/10 pt-3">
        <p v-if="year" class="text-center text-[11px] text-ink-soft/70">© {{ year }} Лажни вести?</p>
      </div>
    </div>
  </footer>
</template>

<script setup lang="ts">
// biome-ignore lint/style/useVueMultiWordComponentNames: name comes from the layout file
import { onMounted, ref } from "vue";

const year = ref<number | null>(null);
onMounted(() => {
    year.value = new Date().getFullYear();
});
</script>
