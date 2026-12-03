---
name: pm-status
description: "Quick PM briefing from task frontmatter — no agent spawn"
origin: LocalHero
allowed-tools: Read, Bash
model: haiku
effort: low
disable-model-invocation: true
---

# /pm-status — Quick Status

Instant project state, computed from the task files' frontmatter. No agents,
no cost, results in seconds.

**Cost**: ~$0 (read only) | **When**: Any time — morning check, before a task, mid-session

## Steps

### 1. Collect the numbers

Run `node /opt/projects/claude-patterns/scripts/tasks-digest.mjs --json --project .`
(id, status, priority, age per task in `project-orchestration/tasks/`).

If `project-orchestration/tasks/` does not exist:
> "No task directory found. This project has no PM system (`project.pm_system` in project.yml)."
> Stop here.

### 2. Display formatted status

Output this format, filled **only** from the digest — never from memory, never from
a plausible-looking guess. Anything the digest does not answer stays as `—`:

```
[PM STATUS]

Tasks: {N} active ({N} in-progress, {N} blocked, {N} planned/backlog), {N} closed
By priority (active): P0 {N} | P1 {N} | P2 {N} | P3 {N}

🔴 BLOCKED:
  {id} — {title} ({age}d)   (up to 5, oldest first)

IN PROGRESS:
  {id} — {title}            (all of them)

Stale (active, age > 14d, not blocked): {N}

→ Run /pulse for full analysis (tech-lead + product-owner)
```
