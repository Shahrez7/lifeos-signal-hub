import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db/client";
import * as schema from "@/db/schema";
import { assignRoleOnSignup } from "./roles";

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  trustedOrigins: process.env.NODE_ENV === "production"
    ? [process.env.BETTER_AUTH_URL ?? ""]
    : ["http://localhost:3000", "http://localhost:8080", "http://localhost:8081", "http://localhost:4173"],

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user:         schema.user,
      session:      schema.session,
      account:      schema.account,
      verification: schema.verification,
    },
  }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
  },

  session: {
    expiresIn:      60 * 60 * 24 * 30,  // 30 days
    updateAge:      60 * 60 * 24,        // refresh if older than 1 day
    cookieCache: {
      enabled: false,
    },
  },

  // Hook runs after every new user is created
  databaseHooks: {
    user: {
      create: {
        after: async (newUser) => {
          await assignRoleOnSignup(newUser.id);
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
export type User    = typeof auth.$Infer.Session.user;
