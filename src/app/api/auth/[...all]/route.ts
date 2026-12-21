import { withErrorHandler } from "@/lib/api/wrappers";
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

const handler = withErrorHandler(toNextJsHandler(auth).GET);

export { handler as GET, handler as POST };
