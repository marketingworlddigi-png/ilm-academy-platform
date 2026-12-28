import { defineConfig } from "vitest/config";
import path from "node:path";

const root = process.cwd();
export default defineConfig({
  resolve: { alias: { "@": path.resolve(root, "src"), "server-only": path.resolve(root, "tests/stubs/server-only.ts") } },
  test: {
    include: ["tests/**/*.test.ts"], testTimeout: 60000, hookTimeout: 120000,
    // The older tests describe the full platform site. The academy tests switch the mode on for themselves.
    env: { NEXT_PUBLIC_SITE_MODE: "platform" },
  },
});
