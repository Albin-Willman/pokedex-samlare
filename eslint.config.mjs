// Run through tools/check.sh (npx, pinned version; the repo has no package.json).
const browser = Object.fromEntries([
  "window", "document", "navigator", "localStorage", "location", "setTimeout", "clearTimeout",
  "atob", "btoa", "Event", "MutationObserver", "POKEMON",
].map(g => [g, "readonly"]));

export default [
  {
    files: ["app.js", "collection.js"],
    languageOptions: { ecmaVersion: 2024, sourceType: "module", globals: browser },
    rules: {
      "no-shadow": "error",
      "no-undef": "error",
      "no-unused-vars": ["error", { caughtErrors: "none" }],
      "no-redeclare": "error",
      "no-const-assign": "error",
      "no-dupe-keys": "error",
    },
  },
];
