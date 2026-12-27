import { isTeamNicknameValid } from "@/entities/team-nickname";
import { z } from "zod";

export const TEAM_NICKNAME_HINT = "簡稱最多中文 4 字或英數 8 字。";
export const TeamNicknameSchema = z
  .string()
  .refine(isTeamNicknameValid, TEAM_NICKNAME_HINT);
