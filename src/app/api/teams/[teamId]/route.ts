import { NotFoundError, CommonReason } from "@/entities/errors";
import { makeAuthorizationService } from "@/infrastructure/auth/services";
import { getTeamController } from "@/interface/controllers/team/get-team.controller";
import { updateTeamController } from "@/interface/controllers/team/update-team.controller";
import { assertObjectId } from "@/interface/validations/guards";
import { withAuth } from "@/interface/http/wrappers";
import { TeamUpdateSchema } from "@/interface/validations/team";
import { NextRequest, NextResponse } from "next/server";

export const GET = (
  _req: NextRequest,
  props: { params: Promise<{ teamId: string }> },
) =>
  withAuth(async (_req, { userId }) => {
    const { teamId } = await props.params;
    assertObjectId(teamId, "teamId");
    const team = await getTeamController({ teamId, userId });
    if (!team) {
      throw new NotFoundError(
        CommonReason.RESOURCE_NOT_FOUND,
        "Team not found",
      );
    }

    return NextResponse.json(team, { status: 200 });
  })(_req);

export const PATCH = (
  _req: NextRequest,
  props: { params: Promise<{ teamId: string }> },
) =>
  withAuth(async (req, { userId }) => {
    const { teamId } = await props.params;
    assertObjectId(teamId, "teamId");
    const authorizationService = makeAuthorizationService();
    await authorizationService.verifyIsTeamAdmin(teamId, userId);

    const { name, nickname } = TeamUpdateSchema.parse(await req.json());
    const team = await updateTeamController(teamId, { name, nickname });

    return NextResponse.json(team, { status: 200 });
  })(_req);
