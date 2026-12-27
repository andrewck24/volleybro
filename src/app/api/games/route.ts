import { ValidationError, CommonReason } from "@/entities/errors";
import { findGameSummariesController } from "@/interface/controllers/game/game-summary.controller";
import { createGameController } from "@/interface/controllers/game/game.controller";
import {
  CreateGameSchema,
  GameSummariesQuerySchema,
} from "@/interface/validations/game";
import { withErrorHandler } from "@/interface/http/wrappers";
import { NextRequest, NextResponse } from "next/server";

export const GET = withErrorHandler(async (req: NextRequest) => {
  const searchParams = req.nextUrl.searchParams;
  const teamId = searchParams.get("ti");
  const lastId = searchParams.get("li") ?? undefined;

  if (!teamId)
    throw new ValidationError(CommonReason.INVALID_INPUT, "teamId is required");

  const { lm: limit } = GameSummariesQuerySchema.parse({
    lm: searchParams.get("lm") ?? undefined,
  });

  const input = { params: { teamId, lastId, limit } };
  const results = await findGameSummariesController(input);

  return NextResponse.json(results);
});

export const POST = withErrorHandler(async (req: NextRequest) => {
  const searchParams = req.nextUrl.searchParams;
  const teamId = searchParams.get("ti");

  if (!teamId)
    throw new ValidationError(CommonReason.INVALID_INPUT, "teamId is required");

  const data = CreateGameSchema.parse(await req.json());
  const input = { params: { teamId }, data };

  const game = await createGameController(input);

  return NextResponse.json(game, { status: 201 });
});
