import { NextRequest, NextResponse } from "next/server";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import { updateTeamLineupsController } from "@/interface/controllers/team/update-team-lineups.controller";
import { assertObjectId } from "@/interface/validations/guards";
import { withAuth } from "@/interface/http/wrappers";
import { UpdateLineupsSchema } from "@/interface/validations/team";
import { PlayerRole } from "@/entities/player";

export const PATCH = (
  _req: NextRequest,
  props: { params: Promise<{ teamId: string }> },
) =>
  withAuth(async (req, { userId }) => {
    const { teamId } = await props.params;
    assertObjectId(teamId, "teamId");
    const authorizationService = container.get<IAuthorizationService>(
      TYPES.AuthorizationService,
    );
    await authorizationService.verifyTeamRole(
      teamId,
      userId,
      PlayerRole.MEMBER,
    );

    const lineups = UpdateLineupsSchema.parse(await req.json());
    const savedLineups = await updateTeamLineupsController(teamId, lineups);

    return NextResponse.json(savedLineups, { status: 200 });
  })(_req);
