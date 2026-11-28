<template>
  <div class="flex min-h-screen flex-col">
    <Navbar />
    <AppLoader />
    <main class="mx-auto flex w-full max-w-[1400px] flex-1 flex-col px-4 pt-8 pb-16">
      <slot />
    </main>
    <Footer />
  </div>
</template>

<script setup lang="ts">
import { usePageContext } from "vike-vue/usePageContext";
import { onMounted } from "vue";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import AppLoader from "../components/layout/AppLoader.vue";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import Footer from "../components/layout/Footer.vue";
// biome-ignore lint/correctness/noUnusedImports: used in <template> only
import Navbar from "../components/layout/Navbar.vue";
import type { SavedAnonState } from "../composables/useGameSession";
import { getMkDateString } from "../database/drizzle/queries/util";
import { onSyncAnonymousSession } from "../pages/index/Game.telefunc";

const pageContext = usePageContext();

onMounted(async () => {
    if (!pageContext.user) return;
    const key = `lv_anon_${getMkDateString()}`;
    const raw = localStorage.getItem(key);
    if (!raw) return;
    try {
        const saved = JSON.parse(raw) as SavedAnonState;
        await onSyncAnonymousSession({
            challengeId: saved.challengeId,
            wrongGuessesCount: saved.wrongGuessesCount,
            hintsUsedCount: saved.hintsUsedCount,
            progress: saved.progress,
            usedLifelines: saved.usedLifelines,
            freeAssists: saved.usedLifelines?.freeAssists ?? [],
        });
        localStorage.removeItem(key);
        window.location.reload();
    } catch (e) {
        if (e instanceof SyntaxError) {
            localStorage.removeItem(key);
        }
        // Network/telefunc failures: keep the guest state and retry next landing.
    }
});
</script>
