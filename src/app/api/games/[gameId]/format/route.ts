import { changeFormatController } from "@/interface/controllers/game/game.controller";
import { ChangeFormatSchema } from "@/interface/validations/game";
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
    const data = ChangeFormatSchema.parse(await req.json());

    const game = await changeFormatController({ params: { gameId }, data });
    return NextResponse.json(game, { status: 200 });
  })(_req);
