import type { Config } from "vike/types";
import vikeVue from "vike-vue/config";

// Inline (pre-paint) so a saved dark theme is applied before first render. Must be injected as raw
// HTML via Vike's headHtmlEnd hook: Vue's SSR renderer strips <script> content from +Head.vue.
const themeInit =
    '<script>(() => { try { if (localStorage.getItem("theme") === "dark") { document.documentElement.classList.add("dark"); document.querySelector(\'meta[name="theme-color"]\')?.setAttribute("content", "#1a1714"); } } catch (e) {} })();</script>';

const config: Config = {
    title: "Лажни вести? — погоди го насловот",
    description: "Дали стварно?! Дневна игра за погодување македонски наслови.",
    lang: "mk",
    headHtmlEnd: themeInit,

    passToClient: ["user"],
    extends: [vikeVue],
};

export default config;
