# Knowledge graph (graphify + code-review-graph)

Two local, zero-LLM-token graphs of this repo (tree-sitter AST). Prefer them over
grep/find for structural questions; use grep for exact strings (copy, config
values, log text). Append `--graph-tried` to a grep to bypass the hook.

## Which tool for what

| Question | Use |
|---|---|
| Where is X defined / who calls X | `graphify def X`, `graphify callers X`, or MCP `semantic_search_nodes_tool`, `query_graph_tool` (`callers_of`, `callees_of`) |
| How does a feature span files | `graphify query "<question>"` |
| Relationship between two things | `graphify path "A" "B"` / `graphify explain "X"` |
| Blast radius before a refactor | MCP `get_impact_radius_tool`; `code-review-graph detect-changes --base HEAD~1 --brief` |
| Architecture overview | MCP `list_communities_tool` / `get_community_tool`; `graphify-out/GRAPH_REPORT.md` |
| Reviewing a diff | MCP `get_review_context_tool` |

## Keeping them fresh

- Manual: `graphify update .` (AST only, no API cost) and `code-review-graph update`.
- Full rebuild: `graphify update . --force`, `code-review-graph build`.
- Auto (recommended, see the guide this setup follows):
  - a Claude Code **Stop** hook running `code-review-graph update --skip-flows` (sub-second, PID-guarded);
  - git hooks via `graphify hook install` (rebuild after commit and branch switch, in the background).
  - Do not run `graphify update` from a per-turn Claude hook; it is too slow.
- Check freshness: `head -15 graphify-out/GRAPH_REPORT.md`, `code-review-graph status`.

## Setup on a new machine

```bash
uv tool install graphifyy && uv tool install code-review-graph
graphify update . && code-review-graph build
code-review-graph install --platform claude-code --no-instructions --no-hooks -y
graphify claude install          # optional: graphify's search hook + CLAUDE.md block
graphify hook install            # optional: auto-update on commit / branch switch
```

Ignore rules live in `.graphifyignore` and `.code-review-graphignore`. Generated
output (`graphify-out/`, `.code-review-graph/`) is gitignored, as is `.mcp.json`.

## Caveats

- Both parse code only. Markdown and images need `/graphify` (LLM) and are not in the AST graph.
- Next.js file-based routing and server actions are not call edges, so a route's
  `page.tsx` or a server action may look unreferenced. Check `app/` and `features/*/actions.ts` for those.
