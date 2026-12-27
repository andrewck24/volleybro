import { MatchInfoChangeSchema } from "@/interface/validations/game";
import {
  changeMatchInfoController,
  findGameController,
} from "@/interface/controllers/game/game.controller";
import { assertObjectId } from "@/interface/validations/guards";
import { withErrorHandler } from "@/interface/http/wrappers";
import { NextRequest, NextResponse } from "next/server";

export const GET = (
  _req: NextRequest,
  props: { params: Promise<{ gameId: string }> },
) =>
  withErrorHandler(async (_req) => {
    const { gameId } = await props.params;
    assertObjectId(gameId, "gameId");
    const input = { params: { id: gameId } };

    const game = await findGameController(input);

    return NextResponse.json(game, { status: 200 });
  })(_req);

export const PATCH = (
  request: NextRequest,
  props: { params: Promise<{ gameId: string }> },
) =>
  withErrorHandler(async (req) => {
    const { gameId } = await props.params;
    assertObjectId(gameId, "gameId");
    const data = MatchInfoChangeSchema.parse(await req.json());
    const game = await changeMatchInfoController({ params: { gameId }, data });

    return NextResponse.json(game);
  })(request);
