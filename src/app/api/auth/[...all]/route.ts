import { withErrorHandler } from "@/interface/http/wrappers";
import { auth } from "@/infrastructure/auth/auth";
import { toNextJsHandler } from "better-auth/next-js";

const handler = withErrorHandler(toNextJsHandler(auth).GET);

export { handler as GET, handler as POST };
