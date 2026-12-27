import js from "@eslint/js";
import globals from "globals";

export default [
    { ignores: ["node_modules/**", "qa-results/**"] },
    {
        files: ["js/**/*.js"],
        ...js.configs.recommended,
        languageOptions: { globals: globals.browser },
        rules: {
            ...js.configs.recommended.rules,
            "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }]
        }
    },
    {
        files: ["tests/**/*.mjs", "scripts/**/*.mjs", "eslint.config.js"],
        ...js.configs.recommended,
        languageOptions: { globals: { ...globals.node, ...globals.browser } },
        rules: {
            ...js.configs.recommended.rules,
            "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }]
        }
    }
];
