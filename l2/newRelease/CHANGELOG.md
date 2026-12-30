# newRelease

## 2026-12-30 (l4_p4_497 s4)

- The retry chain accepts `/listed` and no longer accepts `/redoAffected`. A task that ends done and writes `Refused:` fails the phase; `failed:` is unchanged, and `Failed:` is not a refusal.

## 2026-12-22 (l4_p4_415 s3)

- Integration adjustments: a `handled` need shows how this module does without the field; a `staleSource` one shows the name and the published record. The adjustment of a row is a request to this module (the one that receives), and a draft of this module, not of the producer, blocks it. A row with no published record to look at (`missing`, `noEvent`) keeps the reason and has no action, as before.

## 2026-12-18 (l4_p4_371 s4)

- `tobe.ts`: `closeConfirmedImproveRound` is exported; the planner's `/implemented /confirm` command calls it, so a change confirmed by command marks what it met as `implemented` in `improve.defs.ts` like the screen does.

## 2026-12-18 (l4_p4_370 s2b)

- Ontology panel: any `filledBy` (`platform`, `module` or legacy `system`) is read only. `filledBy` stays a protected property.
- The New Release comparator treats a legacy `system` as equal to `platform` on a role and to `module` on a module table.

## 2026-12-03 (l4_p4_262 s2b)

- Dropped the leftovers of oracle checks I8 and I13: the `oracle.I8` and `oracle.I13` texts, their tab and issue filters in the general, access and journeys models; the oracle title reads I1-I14.

## 2026-12-03 (l4_p4_263 s1)

- Ontology panel: a `filledBy: "system"` field is read only, and `filledBy` is a protected property (like `derived`).

## 2026-09-20 — ui_02 compact tabs and review menu

- Tabs stack icon over the name in eight equal columns; long pt-BR labels wrap to two lines. No horizontal tab scroll.
- Below 420px of the index panel, only the active tab keeps its name (Nav 3 fallback); inactive tabs stay icon-only with `aria-label`/`title`.
- Review opens on the first `authorities` actor. Everyone remains a comparison option. Removals stay in a collapsed section there, never on an actor filter.
- Review draws a compact vertical menu: indent, hub/group chevrons, children collapsed except the selected trail. Status is the writing (bold / muted / struck); badges left the nav.
- Detail content stays at the top of its pane.

## 2026-09-20 — ui_03 current i18n catalogs in Studio

- `loadNewReleaseMessages` tries `mls.stor.files` for each candidate before the static URL of the same file.
- Studio `getValueInfo().content = null` falls through to `getContent()`, matching the live 102035 catalog.
- A stale language/project load no longer overwrites a newer one.
- Static release HTTP remains the old catalog until the runtime publish task.

## 2026-09-20 — ui_01 Review tab

- Eighth tab **Review** reads `l4/<module>/pool/l2/web/menu.json` of the selected project (schema `2026-09-20-p2-menu-v2.2`).
- Actor selector uses `authorities` order; a hub reveals descendants; an explicit node without a visible ancestor becomes a root.
- `new`/`change` are bold with distinct labels, `keep` is muted, `remove` is struck through. The state is also in text. `meta.removed` is a separate tree, only in Everyone, and is not a navigation link.
- Pending `tobe/plan` (`manifest.changes.length > 0`) hides the menu and shows a disabled **Calculate changes**. A valid menu shows a disabled **Continue**. Neither button dispatches an agent.
- Collapsed Pool section lists the three boxes via `listPoolBoxForProject` (file, from, round/3, mode, subject).
- Apply / Execute and the seven existing tabs are unchanged.
