import { MatchCategory, MatchDivision, MatchPhase } from "@/entities/game";

const UNSPECIFIED = "不指定";

export const phase = {
  [MatchPhase.NONE]: UNSPECIFIED,
  [MatchPhase.ELIM]: "淘汰賽",
  [MatchPhase.SEED]: "排位賽",
  [MatchPhase.QUAL]: "資格賽",
  [MatchPhase.FINAL]: "決賽",
};

export const division = {
  [MatchDivision.NONE]: UNSPECIFIED,
  [MatchDivision.MEN]: "男排",
  [MatchDivision.WOMEN]: "女排",
  [MatchDivision.MIXED]: "混排",
};

export const category = {
  [MatchCategory.NONE]: UNSPECIFIED,
  [MatchCategory.SENIOR]: "成年",
  [MatchCategory.JUNIOR]: "青年",
  [MatchCategory.YOUTH]: "少年",
};
