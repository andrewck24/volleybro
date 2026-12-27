import { AuthenticationError, AuthReason } from "@/entities/errors";
import { createTeamController } from "@/interface/controllers/team/team.controller";
import { CreateTeamSchema } from "@/interface/validations/team";
import { withErrorHandler } from "@/interface/http/wrappers";
import { auth } from "@/infrastructure/auth/auth";
import { headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

export const POST = withErrorHandler(async (request: NextRequest) => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    throw new AuthenticationError(
      AuthReason.SESSION_REQUIRED,
      "Authentication is required",
    );
  }

  const body = await request.json();
  const { name, nickname } = CreateTeamSchema.parse(body);

  const team = await createTeamController({
    name,
    nickname,
    userId: session.user.id,
    userName: session.user.name,
  });

  return NextResponse.json(team, { status: 201 });
});
