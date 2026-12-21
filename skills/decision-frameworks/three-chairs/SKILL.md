---
name: three-chairs
description: "Use at the idea or work-breakdown stage, before /analyze, when a decision is still fuzzy: runs the Disney strategy (Dreamer, Realist, Critic) as three separate agent passes plus an observer synthesis, and returns a vision, a plan, a risk list and open questions. Triggers on: /three-chairs, 'trzy krzesła', 'metoda Disneya', 'marzyciel realista krytyk', 'przemyślmy ten pomysł z trzech perspektyw'. Not for small tasks, bug fixes or refactors."
origin: LocalHero-patterns
allowed-tools: Read, Glob, Grep, Agent
model: sonnet
effort: medium
---

# /three-chairs — Dreamer, Realist, Critic

Walt Disney strategy (Robert Dilts, NLP): one idea judged from three separate positions, in order.
The point is to keep three modes of thinking from contaminating each other. A critic who speaks too
early kills the idea before it is developed; a dreamer with no realist produces a plan nobody can run.

**Standalone.** This skill is not wired into `/analyze` or `/orchestrate`. It writes nothing to the
repository unless `--out <path>` is given. Its result can be pasted into the "Open questions" section
of an analysis by hand.

## When to use / not use

Use when the shape of the work is still open: a new bounded context, a new capability, a large work
split, a choice between very different approaches.

Do NOT use for: a bug fix, a refactor with a known target, a task that already has an approved
analysis, anything where the answer is a lookup. The panel in `/review-panel` is the critic for code;
this skill is for ideas.

## Why separate agents, not one model playing three parts

One model in one context agrees with itself: the critic concedes to the dreamer in two sentences. So
each chair is its own agent call with its own prompt, and each sees only what its role needs.

| Chair | Agent | Sees | Does not see |
|-------|-------|------|--------------|
| 1. Dreamer | `general-purpose`, no tools needed | the idea, the one-line project purpose, the goal | constraints, budget, existing code |
| 2. Realist | `ecc:planner` | the idea + the Dreamer's output + project constraints (CLAUDE.md, relevant ADRs) | the Dreamer's reasoning beyond the final options |
| 3. Critic | `reviewer-skeptic` | the idea + the Realist's plan + the constraints | the Dreamer's enthusiasm (options only) |
| Observer | the main session | everything | — |

The Observer is the fourth position from Dilts' extended form: it neutrally merges the three outputs
and decides whether another round is needed.

## Arguments

`$ARGUMENTS`: the idea in one or two sentences (required), plus optional:
- `--rounds <1|2>` — default 1. A second round runs only if the Critic returned a blocking item (see below).
- `--out <path>` — also save the result as markdown there. Default: print in the conversation only.

If the idea is missing or is just a task id, ask for one sentence of intent. Do not guess.

## Workflow

### Step 0 — frame (main session, no agent)
State back, in 3 lines: the idea, who benefits, what "done" would look like. If any of the three is
unknown, ask once, then continue with the stated assumption marked as an assumption.
Read the project `CLAUDE.md` and, if the idea touches a named context, only that context's ADR list.
Do not sweep `src/`; use an `Explore` agent if file discovery is really needed.

### Step 1 — Dreamer
Prompt the agent with the idea and purpose only. Required output:
- 4–6 distinct directions, at least one of which drops an assumption stated in the idea
  and at least one that is much smaller than the idea.
- For each: what it makes possible for the user, in one sentence.
- No feasibility talk, no "but". If the agent starts hedging, the pass failed; rerun once.

### Step 2 — Realist
Give the idea, the Dreamer's directions, the constraints. Required output:
- Pick 1–2 directions and say why; say explicitly which directions were left out and why.
- A work breakdown: steps in order, each with an owner kind (agent/human), a size (S/M/L) and its
  dependency. Name the first step that can be done in one session.
- What must be decided by the owner before step 1 (not by an agent).

### Step 3 — Critic
Give the idea and the Realist's plan. Rules in the prompt, verbatim:
- Your job is to make the plan better, not to approve it. "Looks good" is not an allowed answer.
- Return 3–7 findings. Each: the concrete failure (who, doing what, gets what wrong result),
  a severity (`blocking` = the plan fails or harms a user/data/security; `serious`; `minor`),
  and one specific change to the plan that removes it.
- If you find no `blocking` item, name the weakest assumption in the plan and the evidence you would
  need to trust it. Do not invent a blocker to look useful.
- Check against the constraints you were given (cost, security, project rules), not against taste.

### Step 4 — Observer synthesis (main session)
1. If the Critic returned a `blocking` item and `--rounds` allows it: send the Critic's findings back
   to the Realist for a revised plan, then to the Critic once more. Stop after that; never a third lap.
2. Merge. Resolve duplicates, keep the Critic's severity, drop findings that contradict a stated
   constraint, and say so.
3. Separate what the agents decided from what only the owner can decide.

## Output format

Write in the user's language. Keep it to one screen where possible.

```
## Three chairs: <idea in 6 words>

**Assumptions**: <3 lines from step 0, assumptions marked>

### Dreamer
<4-6 directions, one line each>

### Realist
**Chosen**: <direction(s) and why>  **Left out**: <what and why>
<work breakdown, numbered>

### Critic
| # | Severity | Failure | Change to the plan |

### Observer
**Verdict**: go / go with changes / rethink
**Changed after critique**: <what moved in the plan>
**Owner decisions needed**: <list>
**Open questions**: <list; paste-ready for /analyze>
**Next step**: <the single first action>
```

## Cost and limits

- 3 agent calls in a round, 5 in a two-round run, all on Sonnet. The Observer adds the main session's tokens.
- Not deterministic. The same idea run twice gives different directions; that is expected for the
  Dreamer. If the verdict flips between runs, that itself is a finding: the idea is under-specified.
- The output is advice. It does not create a task file, an ADR or an analysis.

## Check after a run (for whoever is evaluating this skill)

The skill earned its place only if at least one of these is true; record which:
- The Dreamer produced a direction the owner had not considered.
- The Critic found a failure the Realist's plan did not cover and that the owner agrees is real.
- The Observer's "owner decisions needed" list contains something that would otherwise have surfaced late.

If none holds, the plain `/analyze` flow was enough for that idea.
