<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Money is stored as integer kopecks (`*_kopecks` bigint) and computed via `src/lib/money.ts`; never use floats for sums — keeps totals exact to the kopeck.
- Data access goes straight from the browser client with RLS (owner = `auth.uid()`) enforcing isolation; no server functions are needed for CRUD.
- Application table grants must be least-privilege: authenticated CRUD only for owner-managed construction data, owner SELECT only for Telegram links, and service-role-only access to bot internals; never grant TRUNCATE to public/browser roles — RLS does not protect whole-table operations.
- A stage with expenses cannot be deleted: enforced by the `ON DELETE RESTRICT` composite FK `(stage_id, project_id)`, so the UI only mirrors the DB rule.
- New projects are created via the `create_project(_name, _stages)` RPC (security invoker) so the project and its starting stages are inserted atomically.
- Excel export is built client-side with SheetJS (`buildExpensesWorkbook` in `src/lib/excel.ts`, lazily imported) — keep it pure so `excel.test.ts` covers it.
- Expense chart aggregations stay in pure analytics helpers consuming the selected project's query data — keeps all chart modes testable and synchronized with CRUD invalidations.
- Telegram bot: webhook at /api/public/telegram/webhook (secret derived from TELEGRAM_API_KEY) uses service-role only via SECURITY DEFINER RPCs (tg_redeem_code, tg_save_expense) that re-check the link on every save; site-side link/unlink uses auth.uid() RPCs — keeps linking, unlinking and saving atomic and isolated per user.
- Never expose the managed `realtime` schema through the public API and never add public views or functions that read `realtime.subscription` — its table grants are platform-managed, so the API boundary is what keeps it unreachable.
