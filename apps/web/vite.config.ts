import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import checker from "vite-plugin-checker";
import tsconfigPaths from "vite-tsconfig-paths";

const isDev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT ?? 3001);

export default defineConfig({
  define: {
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    tsconfigPaths(),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
    isDev
      ? nitro({
          preset: "bun",
        })
      : undefined,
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
    port,
    host: "127.0.0.1",
    strictPort: !isDev,
    ...(isDev && {
      headers: {
        "Content-Security-Policy": "frame-ancestors *",
      },
    }),
  },
  preview: {
    port,
  },
});
