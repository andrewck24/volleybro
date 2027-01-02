import { z } from "zod";
import type { BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

export const TEST_SITE_ORIGIN = "https://volleybro-test.vercel.app";
const TEST_SITE_HOST = "volleybro-test.vercel.app";
const TEST_SITE_DB = "test";

type TestEmailSignInConfig = {
  email: string;
};

export const getTestEmailSignInConfig = (
  env: Partial<NodeJS.ProcessEnv> = process.env,
): TestEmailSignInConfig | undefined => {
  if (
    env.NEXT_PUBLIC_TEST_EMAIL_SIGN_IN !== "true" ||
    env.VERCEL_PROJECT_PRODUCTION_URL !== TEST_SITE_HOST ||
    (env.BETTER_AUTH_URL !== TEST_SITE_ORIGIN &&
      env.BETTER_AUTH_URL !== `${TEST_SITE_ORIGIN}/`)
  )
    return;

  const email = env.TEST_SITE_USER_EMAIL?.trim().toLowerCase();
  if (!email || !z.email().safeParse(email).success) return;
  return { email };
};

export const getTestDatabaseEmailSignInConfig = (
  databaseName: string,
  env: Partial<NodeJS.ProcessEnv> = process.env,
) =>
  databaseName === TEST_SITE_DB ? getTestEmailSignInConfig(env) : undefined;

export const testEmailSignInOptions = (
  databaseName: string,
  env: Partial<NodeJS.ProcessEnv> = process.env,
): Pick<BetterAuthOptions, "emailAndPassword" | "plugins"> => {
  const config = getTestDatabaseEmailSignInConfig(databaseName, env);
  if (!config) return {};
  return {
    emailAndPassword: { enabled: true, disableSignUp: true },
    plugins: [
      {
        id: "test-email-sign-in",
        hooks: {
          before: [
            {
              matcher: (ctx) => ctx.path === "/sign-in/email",
              handler: createAuthMiddleware(async (ctx) => {
                const email: unknown = ctx.body?.email;
                if (
                  typeof email !== "string" ||
                  email.toLowerCase() !== config.email
                )
                  throw new APIError("UNAUTHORIZED", {
                    code: "INVALID_EMAIL_OR_PASSWORD",
                    message: "Invalid email or password",
                  });
              }),
            },
          ],
        },
      },
    ],
  };
};
