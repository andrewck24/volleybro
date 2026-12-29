import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { testUtils } from "better-auth/plugins";
import { ObjectId, type Db } from "mongodb";

export function createFixtureAuth(db: Db, baseURL: string, secret: string) {
  const auth = betterAuth({
    baseURL,
    secret,
    user: { modelName: "users" },
    session: {
      modelName: "sessions",
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    account: { modelName: "accounts" },
    database: mongodbAdapter(db),
    plugins: [testUtils()],
  });
  return { auth, db };
}

export async function createFixture(
  { auth, db }: ReturnType<typeof createFixtureAuth>,
  email: string,
  name: string,
) {
  const { test } = await auth.$context;
  const id = new ObjectId();
  const user = await test.saveUser(
    test.createUser({ id: id.toHexString(), email, name }),
  );
  const persisted = await db.collection("users").findOne({ _id: id });
  if (
    user.id !== id.toHexString() ||
    persisted?.email !== email ||
    persisted.name !== name
  )
    throw new Error("Synthetic user failed BSON ObjectId persistence check");
  const { cookies } = await test.login({ userId: user.id });
  return { email, name, cookies };
}
