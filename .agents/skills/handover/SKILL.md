---
name: handover
description: Record the end of a Zill phase in HANDOVER.md. Use after verify passes or when the user types /handover.
---
# Handover

Append this block to the top of `HANDOVER.md` (newest first). Fill every field from real command output;
write "not run" where something was not run.

```markdown
## Phase N: <title> (<YYYY-MM-DD>)
- Commit: <short sha> "<message>"
- typecheck / guardrails / build: pass or fail
- Tests: <passed>/<total> in <files> files
- Data: marina <bytes> B, <buildings> buildings, <nodes> nodes, <edges> edges, default heights <pct>%
        downtown <same>   (or "not built yet")
- Engine timing: <ms> (or "not measured")
- Definition of Done: <item: pass/fail/not run>
- Deviations from SPEC: <none, or each with the reason>
- Needs the owner: <human checks still open>
- Next: Phase N+1
```
Get the sha with `git rev-parse --short HEAD` after committing, then commit the note as
`docs(handover): record phase N`.
