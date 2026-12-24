import base from "./commitlint.config.js";

const titleConfig = {
  ...base,
  rules: {
    ...base.rules,
    "body-empty": [0],
    "refs-trailer": [0],
    "header-max-length": [0],
  },
};

export default titleConfig;
