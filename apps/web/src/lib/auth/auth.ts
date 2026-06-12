import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { userProfiles } from "@/lib/db/schema";
import { track } from "@/lib/posthog";
import { trialEndsAtFromNow } from "@/lib/trial";

const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3001";

export const auth = betterAuth({
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins:
    process.env.NODE_ENV === "production"
      ? [baseURL]
      : [baseURL, "http://localhost:3000", "http://localhost:3001"],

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
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },

  databaseHooks: {
    user: {
      create: {
        after: async (newUser) => {
          const trialEndsAt = trialEndsAtFromNow();
          await db
            .insert(userProfiles)
            .values({ userId: newUser.id, plan: "trial", trialEndsAt })
            .onConflictDoNothing();
          track(newUser.id, "signup.completed");
        },
      },
    },
  },

  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
