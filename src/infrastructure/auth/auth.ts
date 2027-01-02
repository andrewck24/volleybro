import { handleUserCreated } from "@/infrastructure/auth/auth-hook";
import { authModels } from "@/infrastructure/auth/auth-models";
import { connectToMongoDB } from "@/infrastructure/db/mongoose/connect-to-mongodb";
import type { Db, MongoClient } from "mongodb";
import {
  getTestDatabaseEmailSignInConfig,
  getTestEmailSignInConfig,
  testEmailSignInOptions,
} from "@/infrastructure/auth/test-email-sign-in";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { personName } from "@/shared/person-name";
import { mongodbAdapter } from "better-auth/adapters/mongodb";

const authOptions = {
  ...authModels,
  onAPIError: {
    errorURL: "/auth/error",
  },
  session: {
    ...authModels.session,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  socialProviders: {
    google: {
      prompt: "select_account",
      clientId: process.env.AUTH_GOOGLE_ID as string,
      clientSecret: process.env.AUTH_GOOGLE_SECRET as string,
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/update-user") {
        const session = await getSessionFromCtx(ctx, {
          disableCookieCache: true,
          disableRefresh: true,
        });
        if (
          !session?.user ||
          !ctx.body ||
          typeof ctx.body !== "object" ||
          ctx.body.userId !== session.user.id
        ) {
          throw new APIError("UNAUTHORIZED", {
            code: "UNAUTHORIZED",
            reason: "SESSION_REQUIRED",
            message: "Session required",
          });
        }
        delete ctx.body.userId;
      }
      if (
        ctx.path === "/update-user" &&
        ctx.body &&
        typeof ctx.body === "object" &&
        "image" in ctx.body
      ) {
        throw new APIError("BAD_REQUEST", {
          code: "VALIDATION",
          reason: "INVALID_INPUT",
          message: "Invalid input",
        });
      }
    }),
  },
  databaseHooks: {
    user: {
      update: {
        before: async (data) => {
          if (data.name === undefined) return;
          const name = personName(data.name);
          if (name === null)
            throw new APIError("BAD_REQUEST", {
              code: "VALIDATION",
              reason: "INVALID_INPUT",
              message: "Invalid input",
            });
          return { data: { ...data, name } };
        },
      },
      create: {
        after: async (user) => {
          console.log(`[Better Auth Hook] User created: ${user.id}`);
          await handleUserCreated({ id: user.id, email: user.email });
        },
      },
    },
  },
} satisfies BetterAuthOptions;

const createAuth = (db: Db) =>
  betterAuth({
    ...authOptions,
    database: mongodbAdapter(db),
    ...(process.env.NEXT_PUBLIC_TEST_EMAIL_SIGN_IN === "true"
      ? testEmailSignInOptions(db.databaseName)
      : {}),
  });

let connectedAuth:
  | { client: MongoClient; instance: ReturnType<typeof createAuth> }
  | undefined;

async function getConnectedAuth() {
  const connection = await connectToMongoDB();
  const client = connection.getClient();

  if (connectedAuth?.client !== client) {
    connectedAuth = { client, instance: createAuth(client.db()) };
  }

  return connectedAuth.instance;
}

export const canUseTestEmailSignIn = async () => {
  if (
    process.env.NEXT_PUBLIC_TEST_EMAIL_SIGN_IN !== "true" ||
    !getTestEmailSignInConfig()
  )
    return false;
  try {
    const connection = await connectToMongoDB();
    return !!getTestDatabaseEmailSignInConfig(
      connection.getClient().db().databaseName,
    );
  } catch {
    return false;
  }
};

export const auth = {
  api: {
    async getSession(options: { headers: Headers }) {
      return (await getConnectedAuth()).api.getSession(options);
    },
  },
  async handler(request: Request) {
    return (await getConnectedAuth()).handler(request);
  },
};
