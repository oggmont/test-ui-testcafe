# Findings

Where the UI build differs from [UI-Test-Design.md](https://github.com/oggmont/design-system-runlist/blob/main/UI-Test-Design.md). The tests keep asserting the design; each case below carries `knownIssue: 'F-nn'` (tags `known-issue`, `f-nn`). Its failure is reported as expected and doesn't fail the run; the run fails the day it passes, so the marker gets removed with the fix. `KNOWN_ISSUES=fail` (or the workflow's `fail_on_known_issues`) makes them fail like any test.

| ID                                                                          | Case                                    | Area                          |
| --------------------------------------------------------------------------- | --------------------------------------- | ----------------------------- |
| [F-01](#f-01-login-doesnt-focus-the-first-empty-field)                      | UT-AUTH-01-E1                           | Login                         |
| [F-02](#f-02-log-in-to-favorite-stays-open-on-the-login-page)               | UT-PL-03-U2                             | Playlist page, signed out     |
| [F-03](#f-03-a-rename-under-an-open-edit-dialog-isnt-detected)              | UT-EDIT-01-P1                           | Edit details (design vs. API) |
| [F-04](#f-04-the-account-menu-buttons-name-doesnt-contain-its-visible-text) | UT-A11Y-01-H1 (every signed-in screen)  | Header, accessibility         |
| [F-05](#f-05-some-avatar-colors-fail-contrast)                              | UT-A11Y-01-H1 (depends on the username) | Avatars, accessibility        |
| [F-06](#f-06-closing-a-dialog-doesnt-return-focus-to-what-opened-it)        | UT-A11Y-01-H3                           | Dialogs, accessibility        |

## F-01 Login doesn't focus the first empty field

**Design** (UT-AUTH-01-E1, from UI-Design.md S1 and the form rules): submitting the Login form with both fields empty shows `Enter your username or email.` and `Enter your password.` under the fields, **and focus is on `Username or email`**.

**Build:** the messages appear, but focus stays on the `Log in` button.

**Why:** `src/pages/LoginPage.jsx`, `handleSubmit`, sets the errors and then, in the same tick, looks for the first invalid field:

```js
setFieldErrors(errors);
if (Object.keys(errors).length) {
  event.currentTarget.querySelector('[aria-invalid="true"]')?.focus();
  return;
}
```

React hasn't re-rendered yet, so no input has `aria-invalid="true"` and nothing is focused. On the first submit the query finds nothing; it only works by accident on a second submit with the errors already shown. Sign up does it right (`requestAnimationFrame(() => form.querySelector('[aria-invalid="true"]')?.focus())`), and UT-SIGN-01-E1 passes.

**Proposed fix** (ui-react-runlist): defer the focus to after the render, as `SignupPage` does:

```js
const form = event.currentTarget;
setFieldErrors(errors);
if (Object.keys(errors).length) {
  requestAnimationFrame(() => form.querySelector('[aria-invalid="true"]')?.focus());
  return;
}
```

A unit test in `LoginPage.test.jsx` (`expect(screen.getByLabelText('Username or email')).toHaveFocus()` after submitting the empty form) would keep it fixed.

**Reproduce:** `KNOWN_ISSUES=fail make one CASE=UT-AUTH-01-E1`.

## F-02 "Log in to favorite" stays open on the Login page

**Design** (UT-PL-03-U2): signed out on a public playlist, `Favorite` opens _Log in to favorite playlists_; `Log in` goes to the Login page, and after logging in the person is back on the playlist.

**Build:** `Log in` navigates to `/login`, but the dialog stays open on top of the Login form (and its overlay blocks the form), so the person can't log in without closing it first.

**Why:** the dialog's state lives in `FavoritesProvider` (`src/features/favorites/FavoritesProvider.jsx`), which wraps every route (`RootLayout`), so it survives the navigation. `LoginPromptDialog`'s `Sign up` and `Log in` are plain `ButtonLink`s that navigate without closing it.

**Proposed fix** (ui-react-runlist): close the dialog when either link is used, e.g. pass `onOpenChange` down and call `onOpenChange(false)` in the links' `onClick`, or close it in `FavoritesProvider` when `location.pathname` changes. A component test: open the dialog, click `Log in`, expect no `dialog` and the `Log in` form.

**Reproduce:** `KNOWN_ISSUES=fail make one CASE=UT-PL-03-U2`.

## F-03 A rename under an open Edit dialog isn't detected

**Design** (UT-EDIT-01-P1): open `Edit details`; meanwhile the playlist is renamed through the API (`rename(P, "Renamed {run}")`, a `PATCH`); `Save` shows `This playlist changed while you were editing. Check the details and save again.`, reloads the name as `Renamed {run}`, and `Save` waits for a change.

**Build:** `Save` succeeds and silently overwrites the other rename (a lost update).

**Why: the two designs disagree.** The UI sends `PATCH /playlists/{id}` with `If-Match: "<version>"` and handles `412` as the design says. But [API-Design.md § Versions](https://github.com/oggmont/design-system-runlist/blob/main/API-Design.md) says `playlist.version` "changes on every change to a playlist's track list", so a rename doesn't change it (checked on dev: after a `PATCH` the version is still `1`, and a second `PATCH` with `If-Match: "1"` answers `200`). The `rename` helper of UI-Test-Design.md §5.3 therefore can't make the dialog stale.

**Proposed fix** (a decision for design-system-runlist): either the API raises `version` on detail changes too (then BR-15's "changed meanwhile" protects names and descriptions, and this case passes as written), or the case arranges the stale state with `touch(P)` (a track change), and its expectation drops "Name now `Renamed {run}`". Until then the test keeps the design's wording.

**Reproduce:** `KNOWN_ISSUES=fail make one CASE=UT-EDIT-01-P1`.

## F-04 The Account menu button's name doesn't contain its visible text

**Design** (UT-A11Y-01-H1, UI-Design.md § Accessibility, WCAG 2.2 AA): no `serious` or `critical` axe violations on any screen.

**Build:** on every signed-in screen axe reports `label-content-name-mismatch` (serious, WCAG 2.5.3 _Label in Name_) for the header's `Account menu` button: it shows the person's initials ("SL"), but its accessible name is "Account menu". A speech-input user who says "click SL" can't reach it.

**Where:** `src/app/layout/Header.jsx`: `<button aria-label="Account menu">` around `<Avatar>` (initials, `aria-hidden`).

**Proposed fix:** a name that contains the visible text, e.g. ``aria-label={`Account menu, ${initials}`}`` or ``aria-label={`${user.display_name}, account menu`}`` (axe accepts the visible text anywhere in the name). UI-Test-Design §7 locates this button as `Account menu`, so change it there in the same change; keep "Account menu" at the start so `/^Account menu/` still finds it.

**Reproduce:** `KNOWN_ISSUES=fail make one CASE=UT-A11Y-01-H1` (the signed-in variants).

## F-05 Some avatar colors fail contrast

**Build:** axe reports `color-contrast` (serious) for avatars on some runs and not others: the background comes from `avatarColor(username)` (`src/lib/cover.js`), and white initials on some of those colors are below 4.5:1. Each run has new usernames, so whether it shows up depends on the run.

**Proposed fix:** pick avatar colors from a palette that is checked for 4.5:1 against white (or choose the text color per background). A unit test over the palette would keep it so.

It shows in the same signed-in cases as F-04, which already mark them; when F-04 is fixed, this one decides whether they pass.

## F-06 Closing a dialog doesn't return focus to what opened it

**Design** (UT-A11Y-01-H3, Design-System.md § Dialog): open `New playlist`, Tab 10 times (focus stays in the dialog), Esc → **focus is back on `New playlist`**.

**Build:** the focus trap works, but after Esc focus is on `<body>`: a keyboard or screen-reader user loses their place.

**Why:** the app's dialogs (`src/components/Modal.jsx`) are opened from state (`New playlist` in the header, `Edit details`, the favorite dialogs), without a Radix `Dialog.Trigger`. Radix's modal dialog, on close, does `event.preventDefault(); context.triggerRef.current?.focus()` (`@radix-ui/react-dialog`), and with no trigger nothing gets focus.

**Proposed fix:** in `Modal` (and `ConfirmDialog`), remember `document.activeElement` when the dialog opens and focus it in `onCloseAutoFocus` (`event.preventDefault(); opener?.focus()`); or render the opening buttons as `Dialog.Trigger`. A component test: focus the opener, open, press Escape, expect the opener to have focus.

**Reproduce:** `KNOWN_ISSUES=fail make one CASE=UT-A11Y-01-H3`.
