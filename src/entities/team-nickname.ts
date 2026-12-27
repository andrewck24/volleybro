import { eastAsianWidth } from "get-east-asian-width";

const MAX_NICKNAME_WIDTH = 8;

export const isTeamNicknameValid = (nickname: string) => {
  let width = 0;
  for (const character of nickname) {
    width += eastAsianWidth(character.codePointAt(0)!, {
      ambiguousAsWide: false,
    });
    if (width > MAX_NICKNAME_WIDTH) return false;
  }
  return true;
};
