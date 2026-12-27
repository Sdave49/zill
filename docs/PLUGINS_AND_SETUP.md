# Setup on Windows 11

## Install
```powershell
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id GitHub.cli -e
```
Open a new terminal, then check: `node -v` (22.12 or newer), `npm -v`, `git --version`.
```powershell
git config --global core.autocrlf false
git config --global init.defaultBranch main
gh auth login
```

## Antigravity
- Open the `zill` folder itself as the workspace, so `AGENTS.md` and `.agents/` load.
- Check the Customizations panel: one always-on rule and six skills must be listed. If not, stop and fix
  that first (folder is `.agents`, rule has `trigger: always_on`).
- Terminal permissions: allow `npm`, `node`, read-only `git`. Keep approval on `git push`, deletes, deploys.
- Use the built-in browser for visual checks.
- Extensions (if you use the IDE): Tailwind CSS IntelliSense. Vitest is optional.

This kit uses `.agents/` (the current default) and skills for `/verify` and `/handover`, because
Antigravity has deprecated workflow files.

## MCP servers
None are required. Skip Playwright MCP (the built-in browser covers it), database, cloud, Firebase,
Figma, search and "memory" servers. Each adds context and failure modes.

## Also skip
ESLint and Prettier setup (`tsc` plus the guardrail script covers the rules that matter), UI component
libraries, icon packs, state libraries, CSS-in-JS, analytics, PWA plugins, third-party "mega skill" packs.

## Vercel
Import the GitHub repository at vercel.com. Framework preset: Vite. Build `npm run build`, output `dist`.
No environment variables, no `vercel.json`. Deploy on the first day so the URL exists, then every push updates it.
Open the URL in a private window to confirm it needs no login.

## Claude
Claude Code reads `CLAUDE.md`, which imports `AGENTS.md`. In a chat without repo access, paste the files
the checkpoint prompt lists.
