<template>
  <header ref="headerEl" class="sticky top-0 z-40 border-b-2 border-ink bg-paper">
    <div class="mx-auto flex w-full max-w-[1400px] items-center justify-between gap-3 px-4 py-3">
      <a href="/" class="flex items-center whitespace-nowrap">
        <img src="/assets/lv_logo.svg" alt="Лажни вести?" class="h-9 w-auto sm:h-10 dark:hidden" />
        <img src="/assets/lv_logo-dark.svg" alt="" aria-hidden="true" class="hidden h-9 w-auto sm:h-10 dark:block" />
      </a>

      <nav class="hidden items-center gap-1.5 md:flex" aria-label="Главно мени">
        <a href="/" :class="linkClass('/')" :aria-current="isActive('/') ? 'page' : undefined">Дома</a>
        <a href="/contest" :class="linkClass('/contest')" :aria-current="isActive('/contest') ? 'page' : undefined">Натпревар</a>
        <a href="/archive" :class="linkClass('/archive')" :aria-current="isActive('/archive') ? 'page' : undefined">Архива</a>
        <a href="/leaderboard" :class="linkClass('/leaderboard')" :aria-current="isActive('/leaderboard') ? 'page' : undefined">
          Рангирање
        </a>
        <a v-if="pageContext.user?.role === 'admin'" href="/admin" :class="linkClass('/admin')" :aria-current="isActive('/admin') ? 'page' : undefined">
          Админ
        </a>
      </nav>

      <div class="flex items-center gap-4">
        <button
          type="button"
          class="btn btn-secondary btn-sm hidden md:inline-flex"
          :aria-label="isDark ? 'Смени на светла тема' : 'Смени на темна тема'"
          :title="isDark ? 'Смени на светла тема' : 'Смени на темна тема'"
          @click="toggleTheme"
        >
          <svg v-if="isDark" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
          <svg v-else xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
        </button>
        <template v-if="pageContext.user">
          <span
            v-if="pageContext.user.currentStreak > 0"
            class="inline-flex items-center gap-1 rounded-md border-2 border-[#1c1b18] bg-amber-400 px-1.5 py-0.5 text-sm font-bold text-[#1c1b18] shadow-hard-sm"
            title="Тековна серија"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="size-4"
              aria-hidden="true"
            >
              <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
            </svg>
            {{ pageContext.user.currentStreak }}
          </span>
          <a href="/account" class="hidden max-w-32 truncate text-sm text-ink-soft hover:text-ink sm:inline">{{ pageContext.user.name }}</a>
        </template>
        <template v-else>
          <a href="/login" class="hidden text-sm text-ink-soft hover:text-ink md:inline">Најава</a>
          <a href="/signup" class="btn btn-primary btn-sm hidden md:inline-flex">Регистрација</a>
        </template>
        <button
          type="button"
          id="main-menu-toggle"
          class="flex size-11 touch-manipulation select-none items-center justify-center rounded-md border-2 border-ink bg-card shadow-hard-sm active:translate-x-[2px] active:translate-y-[2px] active:shadow-none md:hidden"
          :aria-expanded="menuOpen"
          aria-controls="main-menu"
          aria-label="Главно мени"
          @click.stop="menuOpen = !menuOpen"
        >
          <svg v-if="!menuOpen" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="pointer-events-none size-5" aria-hidden="true"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
          <svg v-else xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="pointer-events-none size-5" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
      </div>
    </div>

    <nav id="main-menu" v-show="menuOpen" class="border-t-2 border-ink/10 bg-paper md:hidden" aria-label="Главно мени">
      <div class="mx-auto flex w-full max-w-[1400px] flex-col gap-1 px-4 py-3">
        <a href="/" :class="mobileLinkClass('/')" :aria-current="isActive('/') ? 'page' : undefined" class="rounded-md px-3 py-2 text-sm font-bold" @click="menuOpen = false">Дома</a>
        <a href="/contest" :class="mobileLinkClass('/contest')" :aria-current="isActive('/contest') ? 'page' : undefined" class="rounded-md px-3 py-2 text-sm font-bold" @click="menuOpen = false">Натпревар</a>
        <a href="/archive" :class="mobileLinkClass('/archive')" :aria-current="isActive('/archive') ? 'page' : undefined" class="rounded-md px-3 py-2 text-sm font-bold" @click="menuOpen = false">Архива</a>
        <a href="/leaderboard" :class="mobileLinkClass('/leaderboard')" :aria-current="isActive('/leaderboard') ? 'page' : undefined" class="rounded-md px-3 py-2 text-sm font-bold" @click="menuOpen = false">Рангирање</a>
        <a v-if="pageContext.user?.role === 'admin'" href="/admin" :class="mobileLinkClass('/admin')" :aria-current="isActive('/admin') ? 'page' : undefined" class="rounded-md px-3 py-2 text-sm font-bold" @click="menuOpen = false">Админ</a>
        <hr class="my-1 border-ink/10" />
        <template v-if="!pageContext.user">
          <a href="/login" class="rounded-md px-3 py-2 text-sm font-bold text-ink-soft hover:bg-accent-soft hover:text-ink" @click="menuOpen = false">Најава</a>
          <a href="/signup" class="rounded-md px-3 py-2 text-sm font-bold text-ink-soft hover:bg-accent-soft hover:text-ink" @click="menuOpen = false">Регистрација</a>
        </template>
        <a v-else href="/account" class="rounded-md px-3 py-2 text-sm font-bold text-ink-soft hover:bg-accent-soft hover:text-ink" @click="menuOpen = false">Мој профил ({{ pageContext.user.name }})</a>
        <hr class="my-1 border-ink/10" />
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-bold text-ink-soft hover:bg-accent-soft hover:text-ink"
          @click="toggleTheme"
        >
          <svg v-if="isDark" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
          <svg v-else xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
          {{ isDark ? "Светла тема" : "Темна тема" }}
        </button>
      </div>
    </nav>
  </header>
</template>

<script setup lang="ts">
// biome-ignore lint/style/useVueMultiWordComponentNames: "Navbar" is the established name
import { usePageContext } from "vike-vue/usePageContext";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

const pageContext = usePageContext();

const menuOpen = ref(false);
const headerEl = ref<HTMLElement | null>(null);
const isDark = ref(false);

function toggleTheme() {
    isDark.value = !isDark.value;
    document.documentElement.classList.toggle("dark", isDark.value);
    document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", isDark.value ? "#1a1714" : "#f8f1e4");
    try {
        localStorage.setItem("theme", isDark.value ? "dark" : "light");
    } catch {
        // private mode
    }
}

watch(
    () => pageContext.urlPathname,
    () => {
        menuOpen.value = false;
    },
);

function onKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") menuOpen.value = false;
}

function onDocumentClick(e: MouseEvent) {
    if (menuOpen.value && !headerEl.value?.contains(e.target as Node)) {
        menuOpen.value = false;
    }
}

onMounted(() => {
    isDark.value = document.documentElement.classList.contains("dark");
    document.addEventListener("keydown", onKeydown);
    document.addEventListener("click", onDocumentClick);
});
onBeforeUnmount(() => {
    document.removeEventListener("keydown", onKeydown);
    document.removeEventListener("click", onDocumentClick);
});

const isActive = (href: string) =>
    href === "/"
        ? pageContext.urlPathname === "/" ||
          pageContext.urlPathname === "/play" ||
          pageContext.urlPathname.startsWith("/debrief")
        : pageContext.urlPathname.startsWith(href);

const linkClass = (href: string) =>
    isActive(href)
        ? "rounded-md border-2 border-ink bg-accent px-2.5 py-0.5 text-sm font-bold text-white shadow-hard-sm dark:text-[#1c1b18]"
        : "rounded-md border-2 border-transparent px-2.5 py-0.5 text-sm font-bold text-ink-soft hover:border-ink/30 hover:text-ink";

const mobileLinkClass = (href: string) =>
    isActive(href)
        ? "bg-accent text-white dark:text-[#1c1b18]"
        : "text-ink-soft hover:bg-accent-soft hover:text-ink";
</script>
