import { createEnv } from "@t3-oss/env-core";
import z from "zod";

console.log("import.meta.env", import.meta.env);
console.log("import.meta.env.VITE_SECRET_KEY", import.meta.env.VITE_SECRET_KEY);

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_SECRET_KEY: z.string().min(1),
  },
  runtimeEnv: import.meta.env,
  emptyStringAsUndefined: true,
});
