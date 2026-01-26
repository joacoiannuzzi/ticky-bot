import { checkout, polar, portal } from "@polar-sh/better-auth";
import { db } from "@ticky-bot/db";

import * as schema from "@ticky-bot/db/schema/auth";
import { env } from "@ticky-bot/env/server";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, openAPI, organization } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { polarClient } from "./lib/payments";

const getPolar = () => {
  if (env.POLAR_ACCESS_TOKEN === "disabled") {
    return [];
  }
  return [
    polar({
      client: polarClient,
      createCustomerOnSignUp: true,
      enableCustomerPortal: true,
      use: [
        checkout({
          products: [
            {
              productId: "your-product-id",
              slug: "pro",
            },
          ],
          successUrl: env.POLAR_SUCCESS_URL,
          authenticatedUsersOnly: true,
        }),
        portal(),
      ],
    }),
  ];
};

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema,
  }),
  trustedOrigins: [env.CORS_ORIGIN],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    autoSignIn: true,
  },
  user: {
    deleteUser: {
      enabled: true,
    },
    changeEmail: {
      enabled: true,
    },
  },
  plugins: [
    ...getPolar(),
    tanstackStartCookies(),
    openAPI(),
    admin(),
    organization(),
  ],
});
