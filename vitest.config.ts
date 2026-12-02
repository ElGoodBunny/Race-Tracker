import { configDefaults, defineConfig } from "vitest/config";

// The main folder holds the agents' worktrees in .claude/ and notes outside the project: their copies of tests/ must not run.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, ".claude/**", "Claude outputs/**", "brag-output/**"] },
});
