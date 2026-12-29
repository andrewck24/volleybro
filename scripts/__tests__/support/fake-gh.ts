import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";

export function fakeGh(
  cwd: string,
  artifact: { name: string; number: number },
) {
  const bin = join(cwd, "bin");
  const pull = join(cwd, "pull.json");
  const moved = join(cwd, "moved.json");
  const request = join(cwd, "request.json");
  const args = join(cwd, "request.args");
  mkdirSync(bin);
  writeFileSync(
    join(bin, "gh"),
    `#!/bin/sh
reply() { node -e 'const [file,key,wrap]=process.argv.slice(1);const p={...JSON.parse(require("fs").readFileSync(file)),number:${artifact.number},name:"${artifact.name}"};const bad={body:"wrong",name:"other",number:p.number+1,commit_oid:"0".repeat(40)};if(key)p[key]=bad[key];console.log(JSON.stringify(wrap?{artifact:p}:p))' "${request}" "$1" "$2"; }
case "$*" in
  *PUT*) echo "$*" > "${args}"; cat > "${request}"; if [ -f "${moved}" ]; then cp "${moved}" "${pull}"; fi; reply "$BAD_WRITE" ;;
  *artifacts/${artifact.number}*) reply "$BAD_READBACK" wrap ;;
  *) cat "${pull}" ;;
esac
`,
  );
  chmodSync(join(bin, "gh"), 0o755);
  return {
    pull,
    moved,
    request,
    args,
    env: { PATH: `${bin}${delimiter}${process.env.PATH}` },
  };
}
