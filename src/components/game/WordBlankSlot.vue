<template>
  <template v-if="blank.solved || blank.revealedAnswer">
    <sup class="mr-0.5 align-super text-[10px] font-bold text-accent-strong" aria-hidden="true">{{ blank.index + 1 }}</sup>
    <span
      class="mx-0.5 inline-flex items-center rounded-md border-2 border-ink bg-accent px-2.5 py-0.5 font-bold text-white shadow-hard-sm dark:text-[#1c1b18]"
      :class="popping ? 'animate-pop' : ''"
      :aria-label="`Збор ${blank.index + 1}, решен`"
    >{{ blank.revealedAnswer }}</span>
  </template>
  <template v-else>
    <sup class="mr-0.5 align-super text-[10px] font-bold text-accent-strong" aria-hidden="true">{{ blank.index + 1 }}</sup>
    <span
      class="relative mx-1 inline-flex items-center gap-1 align-middle whitespace-nowrap"
      :class="shaking ? 'animate-shake' : ''"
    >
      <span
        v-for="i in blank.answerLength"
        :key="i"
        aria-hidden="true"
        class="inline-flex size-7 items-center justify-center rounded-md border-2 text-sm font-bold sm:size-9 sm:text-base"
        :class="tileClass(i - 1)"
      >{{ tileChar(i - 1) }}</span>
      <input
        v-model="value"
        type="text"
        :maxlength="blank.answerLength"
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        enterkeyhint="done"
        spellcheck="false"
        :disabled="disabled"
        :readonly="Boolean(blank.options)"
        :aria-label="`Збор ${blank.index + 1}`"
        :data-blank-index="blank.index"
        class="absolute inset-0 h-full w-full opacity-0"
        :class="blank.options ? 'cursor-pointer' : 'cursor-text'"
        @keydown.enter.prevent="onEnterKey"
        @focus="focused = true; emit('focus', blank.index)"
        @blur="focused = false"
      />
    </span>
    <span v-if="blank.wrongAttempts > 0" class="text-xs font-semibold text-wrong" :aria-label="`${blank.wrongAttempts} погрешни обиди`">×{{ blank.wrongAttempts }}</span>
  </template>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import type { ClientChallenge } from "../../composables/useGameSession";

const { blank, disabled } = defineProps<{
    blank: ClientChallenge["blanks"][number];
    disabled: boolean;
}>();

const emit = defineEmits<{
    guess: [word: string];
    focus: [blankIndex: number];
}>();

const value = ref("");
const focused = ref(false);
const shaking = ref(false);
const popping = ref(false);
let shakeTimer: ReturnType<typeof setTimeout> | undefined;
let popTimer: ReturnType<typeof setTimeout> | undefined;

function onEnterKey() {
    if (!blank.options) emit("guess", value.value.trim());
}

function revealedCharAt(position: number): string | undefined {
    return blank.revealedLetters.find((l) => l.position === position)?.char;
}

function tileChar(i: number): string {
    if (value.value.length > 0) {
        if (i < value.value.length) return value.value[i];
        return revealedCharAt(i) ?? "";
    }
    const revealed = revealedCharAt(i);
    if (revealed) return revealed;
    if (blank.letterFeedback && i < blank.letterFeedback.length) {
        return blank.letterFeedback[i].char;
    }
    return "_";
}

function tileClass(i: number): string {
    if (value.value.length > 0) {
        if (i < value.value.length)
            return "border-ink bg-card text-ink shadow-hard-sm";
        if (i === value.value.length)
            return "border-accent bg-accent-soft text-ink";
        return revealedCharAt(i)
            ? "border-ink/30 bg-card text-ink-soft/50"
            : "border-ink/30 bg-card text-transparent";
    }
    if (revealedCharAt(i))
        return "border-ink bg-accent text-white shadow-hard-sm dark:text-[#1c1b18]";
    if (blank.letterFeedback && i < blank.letterFeedback.length) {
        const status = blank.letterFeedback[i].status;
        if (status === "exact")
            return "border-ink bg-accent text-white dark:text-[#1c1b18]";
        if (status === "misplaced")
            return "border-[#1c1b18] bg-amber-400 text-[#1c1b18]";
        return "border-ink bg-ink/15 text-ink-soft";
    }
    if (focused.value && i === 0)
        return "border-accent bg-accent-soft text-ink";
    return "border-ink/30 bg-card text-ink-soft";
}

watch(value, (v) => {
    const clean = v.replace(/\s+/g, "");
    if (clean !== v) value.value = clean;
});

watch(
    () => blank.wrongAttempts,
    () => {
        if (!blank.solved) {
            value.value = "";
            shaking.value = true;
            clearTimeout(shakeTimer);
            shakeTimer = setTimeout(() => (shaking.value = false), 500);
        }
    },
);

watch(
    () => blank.options,
    (options) => {
        if (options) value.value = "";
    },
);

watch(
    () => blank.solved,
    (solved, was) => {
        value.value = "";
        if (solved && !was) {
            popping.value = true;
            clearTimeout(popTimer);
            popTimer = setTimeout(() => (popping.value = false), 400);
        }
    },
);

onBeforeUnmount(() => {
    clearTimeout(shakeTimer);
    clearTimeout(popTimer);
});
</script>
