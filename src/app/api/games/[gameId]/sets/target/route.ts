import { changeTargetScoreController } from "@/interface/controllers/game/set.controller";
import {
  ChangeTargetScoreSchema,
  SetIndexQuerySchema,
} from "@/interface/validations/game";
import { assertObjectId } from "@/interface/validations/guards";
import { withErrorHandler } from "@/interface/http/wrappers";
import { NextRequest, NextResponse } from "next/server";

export const PUT = (
  _req: NextRequest,
  props: { params: Promise<{ gameId: string }> },
) =>
  withErrorHandler(async (req) => {
    const { gameId } = await props.params;
    assertObjectId(gameId, "gameId");
    const data = ChangeTargetScoreSchema.parse(await req.json());
    const { si: setIndex } = SetIndexQuerySchema.parse({
      si: req.nextUrl.searchParams.get("si") ?? undefined,
    });

    const game = await changeTargetScoreController({
      params: { gameId, setIndex },
      data,
    });
    return NextResponse.json(game, { status: 200 });
  })(_req);
