import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        coverage: { provider: "v8" },
        projects: [
            {
                test: {
                    name: "unit",
                    environment: "node",
                    include: ["tests/unit/**/*.test.ts"],
                },
            },
            {
                test: {
                    name: "integration",
                    environment: "node",
                    include: ["tests/integration/**/*.test.ts"],
                    fileParallelism: false,
                },
            },
        ],
    },
});
