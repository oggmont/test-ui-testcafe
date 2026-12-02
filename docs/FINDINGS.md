# Findings

Where the UI build differs from [UI-Test-Design.md](https://github.com/oggmont/design-system-runlist/blob/main/UI-Test-Design.md). The tests keep asserting the design; each case below carries `knownIssue: 'F-nn'` (tags `known-issue`, `f-nn`). Its failure is reported as expected and doesn't fail the run; the run fails the day it passes, so the marker gets removed with the fix. `KNOWN_ISSUES=fail` (or the workflow's `fail_on_known_issues`) makes them fail like any test.

**Fixed:** F-01, F-02 and F-04 to F-07 were found by the UI suites and fixed in the UI: focus after an empty Login, the _Log in to favorite_ dialog left open over Login, the account button's accessible name, avatar contrast, focus after closing a dialog, and a reload loop after a deploy. Their markers and sections are gone; the IDs aren't reused. **Open:** F-03 only.

| ID                                                             | Case          | Area                          |
| -------------------------------------------------------------- | ------------- | ----------------------------- |
| [F-03](#f-03-a-rename-under-an-open-edit-dialog-isnt-detected) | UT-EDIT-01-P1 | Edit details (design vs. API) |

## F-03 A rename under an open Edit dialog isn't detected

**Design** (UT-EDIT-01-P1): open `Edit details`; meanwhile the playlist is renamed through the API (`rename(P, "Renamed {run}")`, a `PATCH`); `Save` shows `This playlist changed while you were editing. Check the details and save again.`, reloads the name as `Renamed {run}`, and `Save` waits for a change.

**Build:** `Save` succeeds and silently overwrites the other rename (a lost update).

**Why: the two designs disagree.** The UI sends `PATCH /playlists/{id}` with `If-Match: "<version>"` and handles `412` as the design says. But [API-Design.md § Versions](https://github.com/oggmont/design-system-runlist/blob/main/API-Design.md) says `playlist.version` "changes on every change to a playlist's track list", so a rename doesn't change it (after a `PATCH` the version is unchanged, and a second `PATCH` with the same `If-Match` answers `200`). The `rename` helper of UI-Test-Design.md §5.3 therefore can't make the dialog stale.

**Proposed fix** (a decision for design-system-runlist): either the API raises `version` on detail changes too (then BR-15's "changed meanwhile" protects names and descriptions, and this case passes as written), or the case arranges the stale state with `touch(P)` (a track change), and its expectation drops "Name now `Renamed {run}`". Until then the test keeps the design's wording.

**Reproduce:** `KNOWN_ISSUES=fail make one CASE=UT-EDIT-01-P1`.
