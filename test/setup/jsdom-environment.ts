import { runInContext } from "node:vm";
import { builtinEnvironments, type Environment } from "vitest/runtime";

const NODE_GLOBALS = [
  "ReadableStream",
  "TransformStream",
  "WritableStream",
  "TextDecoderStream",
  "TextEncoderStream",
] as const;

const jsdom = builtinEnvironments.jsdom;

export default {
  ...jsdom,
  name: "jsdom-with-node-streams",
  async setupVM(options) {
    const vm = await jsdom.setupVM!(options);
    const sandbox = runInContext("this", vm.getVmContext());
    for (const name of NODE_GLOBALS) sandbox[name] = globalThis[name];
    return vm;
  },
} satisfies Environment;
