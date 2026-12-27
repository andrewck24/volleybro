import * as playerController from "@/interface/controllers/player/player.controller";
import { assertObjectId } from "@/interface/validations/guards";
import { withAuth } from "@/interface/http/wrappers";
import {
  CreatePlayerSchema,
  PlayerSchema,
} from "@/interface/validations/player";
import { NextRequest, NextResponse } from "next/server";

export const POST = (
  _req: NextRequest,
  props: { params: Promise<{ teamId: string }> },
) =>
  withAuth(async (req, { userId }) => {
    const { teamId } = await props.params;
    assertObjectId(teamId, "teamId");

    const body = await req.json();
    const validatedData = CreatePlayerSchema.parse(body);

    const player = await playerController.createPlayerController({
      teamId,
      data: validatedData,
      userId,
    });

    return NextResponse.json(player, { status: 201 });
  })(_req);

export const GET = (
  _req: NextRequest,
  props: { params: Promise<{ teamId: string }> },
) =>
  withAuth(async (_req, { userId }) => {
    const { teamId } = await props.params;
    assertObjectId(teamId, "teamId");

    const players = await playerController.getTeamPlayersController({
      teamId,
      userId,
    });

    const validatedPlayers = players.map((p) => PlayerSchema.parse(p));

    return NextResponse.json(validatedPlayers, { status: 200 });
  })(_req);
