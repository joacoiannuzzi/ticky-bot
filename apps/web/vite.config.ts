import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import checker from "vite-plugin-checker";
import tsconfigPaths from "vite-tsconfig-paths";

const isDev = process.env.NODE_ENV !== "production";

export default defineConfig({
  plugins: [
    tsconfigPaths(),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
    nitro({
      preset: "bun",
      plugins: ["./src/app/server/plugins/bot.ts"],
    }),
    isDev
      ? checker({
          typescript: {
            tsconfigPath: "./tsconfig.json",
          },
          enableBuild: false,
        })
      : undefined,
  ].filter(Boolean),
  server: {
    port: 3001,
  },
  preview: {
    port: 3001,
  },
});
