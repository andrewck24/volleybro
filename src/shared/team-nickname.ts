import { eastAsianWidth } from "get-east-asian-width";
import { z } from "zod";

const MAX_NICKNAME_WIDTH = 8;

const isTeamNicknameValid = (nickname: string) => {
  let width = 0;
  for (const character of nickname) {
    width += eastAsianWidth(character.codePointAt(0)!, {
      ambiguousAsWide: false,
    });
    if (width > MAX_NICKNAME_WIDTH) return false;
  }
  return true;
};

export const TEAM_NICKNAME_HINT = "簡稱最多中文 4 字或英數 8 字。";
export const TeamNicknameSchema = z
  .string()
  .refine(isTeamNicknameValid, TEAM_NICKNAME_HINT);
