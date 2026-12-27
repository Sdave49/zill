---
name: verify
description: Run Zill's verification checklist after every phase or when the user types /verify.
---
# Verify

PowerShell, from the repo root. Run one line at a time and check `$LASTEXITCODE` is 0 after each.

```powershell
npm run typecheck
npm run guardrails
npm test
npm run build
git status --short
git log --oneline -5
```
Then:
- [ ] No file outside the phase's list changed (`git diff --stat HEAD`). Explain any that did.
- [ ] `docs/SPEC.md` and `src/types/geo.ts` unchanged.
- [ ] No test skipped (`Select-String -Path src\*,tests\* -Pattern "\.(skip|only)\("` on test files).
- [ ] Phase's Definition of Done: each item pass, fail or not run, with evidence.

Report the real output. Do not summarise a failure as a success.
