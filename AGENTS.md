# AGENTS.md

Instructions for coding agents in this repository. [CONTRIBUTING.md](CONTRIBUTING.md) applies to agents as it does to
people: the evidence bar, the Writing rules and the commands are there.

- Before you change any Markdown file, read [.agents/rules/wastech-mdlint.md](.agents/rules/wastech-mdlint.md): how
  to lint the docs, and how to split a document that outgrows its size budget instead of cutting it.
- The agent skills come from wastech-skills (`.agents/skills/`, pinned in `skills-lock.json`); never edit them here.
  Task specs (`docs/tasks/`) and parked tasks (`docs/backlog/`) stay local: they are gitignored, like `research/`.
