#!/bin/sh
p() { echo "PROBE $1 $2: $3"; }
T="$1"
p "$T" node "$(node -v)"
p "$T" git "$(git --version)"
p "$T" env "VERCEL_ENV=${VERCEL_ENV:-unset} branch=${VERCEL_GIT_COMMIT_REF:-${WORKERS_CI_BRANCH:-unset}}"
p "$T" sha "head=$(git rev-parse HEAD) vercel=${VERCEL_GIT_COMMIT_SHA:-unset} workers=${WORKERS_CI_COMMIT_SHA:-unset}"
p "$T" before "shallow=$(git rev-parse --is-shallow-repository) commits=$(git rev-list --count HEAD) remotes=$(git remote | tr '\n' ',') kb=$(du -sk "$(git rev-parse --git-dir)" | cut -f1)"
start=$(date +%s)
node scripts/preview-build.ts "$T" true
p "$T" script "exit=$? seconds=$(($(date +%s) - start))"
p "$T" after "shallow=$(git rev-parse --is-shallow-repository) commits=$(git rev-list --count HEAD) kb=$(du -sk "$(git rev-parse --git-dir)" | cut -f1)"
base=$(git merge-base --all refs/preview-build/main HEAD)
p "$T" base "$(echo $base) main=$(git rev-parse refs/preview-build/main) changed=$(git diff --name-only --no-renames $base HEAD | wc -l)"
exit 0
