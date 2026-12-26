import ts from "typescript-eslint";
export default [
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "supabase/functions/**",
      "legacy/**",
    ],
  },
  ...ts.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
    },
  },
];
