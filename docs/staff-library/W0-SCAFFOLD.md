# W0: scaffold (orchestrator, before W1)

Done by the orchestrator in `F:\cc-wt\cui-main` on `feat/client-ui-dec`, so no wave-2 agent has to touch a shared file. About ten
minutes of work. Commit once at the end.

## 1. Two new translation namespaces

Create four files, using the same shape as `web/src/i18n/messages/bn/shopErrors.ts` (`import type { MessageTree } from "../types";`,
a `const … = { … } satisfies MessageTree;` and `export default …;`).

| File | Content |
|---|---|
| `web/src/i18n/messages/bn/shopOffline.ts` | `const shopOffline = { title: "অফলাইন বিক্রি" } satisfies MessageTree;` |
| `web/src/i18n/messages/en/shopOffline.ts` | `const shopOffline = { title: "Offline Sales" } satisfies MessageTree;` |
| `web/src/i18n/messages/bn/shopActivity.ts` | `const shopActivity = { title: "লাইব্রেরির কার্যক্রম" } satisfies MessageTree;` |
| `web/src/i18n/messages/en/shopActivity.ts` | `const shopActivity = { title: "Library Activity" } satisfies MessageTree;` |

Each file starts with a one-line comment: "Offline book sales (docs/staff-library/PLAN.md)." or "Library activity (docs/staff-library/PLAN.md)."

Register them in `web/src/i18n/messages/index.ts`:
- add the four imports next to `bnShopCatalogAdmin` / `enShopCatalogAdmin`;
- add `shopOffline: bnShopOffline, shopActivity: bnShopActivity` in the bn map and the same with `en…` in the en map, next to
  `shopCatalogAdmin`.

## 2. Two nav entries

In `web/src/components/shell/staff-nav.ts`:
- add `| "shopOfflineSales"` and `| "shopActivity"` to the `StaffNavKey` union, next to `"shopStock"` / `"shopSettings"`;
- add the entries:
  - right after the `shopOrders` entry:
    ```ts
    {
      key: "shopOfflineSales",
      group: "bookstore",
      href: "/staff/bookstore/offline-sales",
      access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
      icon: Receipt,
    },
    ```
  - right after the `shopSettings` entry:
    ```ts
    {
      key: "shopActivity",
      group: "bookstore",
      href: "/staff/bookstore/activity",
      access: { MASTER_ADMIN: "full" },
      icon: Activity,
    },
    ```
  `Receipt` and `Activity` are already imported from `lucide-react` in that file.

In `web/src/i18n/messages/en/common.ts` and `bn/common.ts`, next to `shopSettings`:

| Key | en | bn |
|---|---|---|
| `shopOfflineSales` | `Offline Sales` | `অফলাইন বিক্রি` |
| `shopActivity` | `Library Activity` | `লাইব্রেরির কার্যক্রম` |

If a test or a list elsewhere enumerates nav keys (grep `shopSettings` under `web/src`), add the two keys there too. Do not run tests.

## 3. Reports folder

Create `docs/staff-library/reports/.gitkeep`.

## 4. Check and commit

- `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: no new errors.
- `npx eslint src/components/shell/staff-nav.ts src/i18n/messages/index.ts`.
- Stage the whole `docs/staff-library/` folder too (the plan, briefs and status were written but not committed). The agents'
  worktrees are made from this branch, so their briefs must be in this commit.
- Commit: `Staff library plan: scaffold (nav entries, offline sales and activity namespaces)`, with the trailer
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Update `ORCHESTRATOR-STATUS.md`.
