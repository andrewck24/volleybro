import * as membershipController from "@/interface/controllers/player/membership.controller";
import { assertObjectId } from "@/interface/validations/guards";
import { withAuth } from "@/interface/http/wrappers";
import {
  ManagePlayerMembershipSchema,
  PlayerSchema,
  UpdatePlayerRoleSchema,
} from "@/interface/validations/player";
import { NextRequest, NextResponse } from "next/server";

export const POST = (
  _req: NextRequest,
  props: { params: Promise<{ playerId: string }> },
) =>
  withAuth(async (req, { userId }) => {
    const { playerId } = await props.params;
    assertObjectId(playerId, "playerId");

    const body = await req.json();
    const validatedData = ManagePlayerMembershipSchema.parse(body);

    const player = await membershipController.createInvitationController({
      playerId,
      email: validatedData.email,
      role: validatedData.role,
      userId,
    });

    const validatedPlayer = PlayerSchema.parse(player);
    return NextResponse.json(validatedPlayer, { status: 201 });
  })(_req);

export const PATCH = (
  _req: NextRequest,
  props: { params: Promise<{ playerId: string }> },
) =>
  withAuth(async (req, { userId }) => {
    const { playerId } = await props.params;
    assertObjectId(playerId, "playerId");

    const body = await req.json();
    const validatedData = UpdatePlayerRoleSchema.parse(body);

    const player = await membershipController.updateRoleController({
      playerId,
      newRole: validatedData.role,
      userId,
    });

    const validatedPlayer = PlayerSchema.parse(player);
    return NextResponse.json(validatedPlayer, { status: 200 });
  })(_req);

export const DELETE = (
  _req: NextRequest,
  props: { params: Promise<{ playerId: string }> },
) =>
  withAuth(async (_req, { userId }) => {
    const { playerId } = await props.params;
    assertObjectId(playerId, "playerId");

    const player = await membershipController.cancelInvitationController({
      playerId,
      userId,
    });

    const validatedPlayer = PlayerSchema.parse(player);
    return NextResponse.json(validatedPlayer, { status: 200 });
  })(_req);
