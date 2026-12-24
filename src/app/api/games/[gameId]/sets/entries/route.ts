import { recordEntriesController } from "@/interface/controllers/game/entry.controller";
import {
  RecordEntriesSchema,
  SetIndexQuerySchema,
} from "@/interface/validations/game";
import { EXPECTED_RECORDER_HEADER } from "@/lib/features/game/pending-writes";
import { assertObjectId } from "@/lib/api/guards";
import { withErrorHandler } from "@/lib/api/wrappers";
import { NextRequest, NextResponse } from "next/server";

export const PUT = (
  _req: NextRequest,
  props: { params: Promise<{ gameId: string }> },
) =>
  withErrorHandler(async (req) => {
    const { gameId } = await props.params;
    assertObjectId(gameId, "gameId");
    const entries = RecordEntriesSchema.parse(await req.json());
    const searchParams = req.nextUrl.searchParams;
    const { si: setIndex } = SetIndexQuerySchema.parse({
      si: searchParams.get("si") ?? undefined,
    });

    const expectedRecorder = req.headers.get(EXPECTED_RECORDER_HEADER);
    const result = await recordEntriesController({
      params: { gameId, setIndex },
      data: entries,
      ...(expectedRecorder === null ? {} : { expectedRecorder }),
    });
    return NextResponse.json(result, { status: 200 });
  })(_req);
