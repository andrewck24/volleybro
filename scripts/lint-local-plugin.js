const noComments = {
  meta: { type: "problem", schema: [] },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (comment.type === "Shebang") continue;
          const directive = /oxlint-(?:dis|en)able/.test(comment.value);
          context.report({
            loc: directive ? { line: 1, column: 0 } : comment.loc,
            message: "Comments are not allowed.",
          });
        }
      },
    };
  },
};

const local = { rules: { "no-comments": noComments } };

export default local;
