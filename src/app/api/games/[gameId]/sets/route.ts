import {
  createSetController,
  updateSetController,
} from "@/interface/controllers/game/set.controller";
import {
  CreateSetSchema,
  SetIndexQuerySchema,
  UpdateSetSchema,
} from "@/interface/validations/game";
import { assertObjectId } from "@/interface/validations/guards";
import { withErrorHandler } from "@/interface/http/wrappers";
import { NextRequest, NextResponse } from "next/server";

export const POST = (
  _req: NextRequest,
  props: { params: Promise<{ gameId: string }> },
) =>
  withErrorHandler(async (req) => {
    const { gameId } = await props.params;
    assertObjectId(gameId, "gameId");
    const data = CreateSetSchema.parse(await req.json());
    const searchParams = req.nextUrl.searchParams;
    const { si: setIndex } = SetIndexQuerySchema.parse({
      si: searchParams.get("si") ?? undefined,
    });

    const input = { params: { gameId, setIndex }, data };

    const game = await createSetController(input);

    return NextResponse.json(game, { status: 201 });
  })(_req);

export const PUT = (
  _req: NextRequest,
  props: { params: Promise<{ gameId: string }> },
) =>
  withErrorHandler(async (req) => {
    const { gameId } = await props.params;
    assertObjectId(gameId, "gameId");
    const data = UpdateSetSchema.parse(await req.json());
    const searchParams = req.nextUrl.searchParams;
    const { si: setIndex } = SetIndexQuerySchema.parse({
      si: searchParams.get("si") ?? undefined,
    });

    const input = { params: { gameId, setIndex }, data };

    const game = await updateSetController(input);

    return NextResponse.json(game, { status: 200 });
  })(_req);
