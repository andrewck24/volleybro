import { handleUserCreated } from "@/lib/auth-hook";
import { connectToMongoDB } from "@/infrastructure/db/mongoose/connect-to-mongodb";
import type { Db, MongoClient } from "mongodb";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";

const authOptions = {
  onAPIError: {
    errorURL: "/auth/error",
  },
  user: {
    modelName: "users",
  },
  session: {
    modelName: "sessions",
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  account: {
    modelName: "accounts",
  },
  socialProviders: {
    google: {
      prompt: "select_account",
      clientId: process.env.AUTH_GOOGLE_ID as string,
      clientSecret: process.env.AUTH_GOOGLE_SECRET as string,
    },
  },
  databaseHooks: {
    user: {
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
  betterAuth({ ...authOptions, database: mongodbAdapter(db) });

let connectedAuth:
  { client: MongoClient; instance: ReturnType<typeof createAuth> } | undefined;

async function getConnectedAuth() {
  const connection = await connectToMongoDB();
  const client = connection.getClient();

  if (connectedAuth?.client !== client) {
    connectedAuth = { client, instance: createAuth(client.db()) };
  }

  return connectedAuth.instance;
}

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

export type Session = ReturnType<typeof createAuth>["$Infer"]["Session"];
export type User = Session["user"];
