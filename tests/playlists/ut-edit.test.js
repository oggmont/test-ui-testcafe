/** UT-EDIT-01 Edit details (UI-Test-Design.md §11.10). */
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, RUN } = require('../../support/data');
const S = require('../../support/session');
const { PlaylistPage } = require('../../pages/app.pages');
const { PlaylistFormDialog, ConfirmDialog, Toast } = require('../../pages/components');

const page = new PlaylistPage();
const dialog = new PlaylistFormDialog('Edit details');
const toast = new Toast();
const draft = `Draft ${RUN}`;

/** A fresh user's playlist "Draft {run}" with the description "Old notes.", open on its page. */
async function onDraft(t, { open = true } = {}) {
  const me = await fresh(t);
  const p = await me.playlist(draft, { description: 'Old notes.' });
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  await t.expect(page.heading.innerText).eql(draft);
  if (open) {
    await t.click(page.editDetails);
    await t.expect(dialog.root.exists).ok();
  }
  return { me, p };
}

fixture('UT-EDIT-01 Edit details').page(`${env.UI_URL}/login`);
const it = cases();

it('UT-EDIT-01-H1', 'Rename', async (t) => {
  await onDraft(t);
  await dialog.fill({ name: `Final ${RUN}` });
  await t.click(dialog.submit);
  await t.expect(toast.message.innerText).eql('Saved');
  await t.expect(page.heading.innerText).eql(`Final ${RUN}`);
});

it('UT-EDIT-01-H2', 'The dialog on open', async (t) => {
  await onDraft(t);
  await t.expect(dialog.name.value).eql(draft);
  await t.expect(dialog.description.value).eql('Old notes.');
  await t.expect(dialog.submit.hasAttribute('disabled')).ok();
  await t.expect(dialog.note.innerText).eql('Public while anyone has it as a favorite, private otherwise.');
});

it('UT-EDIT-01-H3', 'Change only the description', async (t) => {
  await onDraft(t);
  await dialog.fill({ description: 'New notes.' });
  await t.click(dialog.submit);
  await t.expect(page.description.innerText).eql('New notes.');
  await t.expect(page.heading.innerText).eql(draft);
});

it('UT-EDIT-01-H4', 'Clear the description', async (t) => {
  await onDraft(t);
  await dialog.clearDescription();
  await t.click(dialog.submit);
  await t.expect(dialog.root.exists).notOk();
  await t.expect(page.description.exists).notOk();
});

it('UT-EDIT-01-H5', 'From the ⋯ menu', async (t) => {
  await onDraft(t, { open: false });
  await page.headerMenu(draft, 'Edit details');
  await t.expect(dialog.root.exists).ok();
  await t.expect(dialog.name.value).eql(draft);
});

it('UT-EDIT-01-H6', 'Discard changes', async (t) => {
  await onDraft(t);
  await dialog.fill({ name: `Changed ${RUN}` });
  await t.click(dialog.cancel);
  const discard = new ConfirmDialog('Discard your changes?');
  await t.click(discard.button('Discard'));
  await t.expect(dialog.root.exists).notOk();
  await t.expect(page.heading.innerText).eql(draft);
});

it('UT-EDIT-01-H7', 'Keep editing', async (t) => {
  await onDraft(t);
  await dialog.fill({ name: `Changed ${RUN}` });
  await t.pressKey('esc');
  await t.click(new ConfirmDialog('Discard your changes?').button('Keep editing'));
  await t.expect(dialog.name.value).eql(`Changed ${RUN}`);
});

it('UT-EDIT-01-E1', 'Nothing changed', async (t) => {
  await onDraft(t);
  await dialog.fill({ name: draft });
  await t.expect(dialog.submit.hasAttribute('disabled')).ok();
});

it('UT-EDIT-01-E2', 'Blank name', async (t) => {
  await onDraft(t);
  await dialog.fill({ name: '   ' });
  await t.expect(dialog.submit.hasAttribute('disabled')).ok();
});

it('UT-EDIT-01-I1', 'Name max length', async (t) => {
  await onDraft(t);
  await t.typeText(dialog.name, 'n'.repeat(130), { replace: true, paste: true });
  await t.expect(dialog.name.value).eql('n'.repeat(120));
});

it('UT-EDIT-01-P1', 'Changed meanwhile', { knownIssue: 'F-03' }, async (t) => {
  const { me, p } = await onDraft(t);
  await me.rename(p.id, `Renamed ${RUN}`);
  await dialog.fill({ name: `Mine ${RUN}` });
  await t.click(dialog.submit);
  await t
    .expect(dialog.formError.innerText)
    .eql('This playlist changed while you were editing. Check the details and save again.');
  await t.expect(dialog.name.value).eql(`Renamed ${RUN}`);
  await t.expect(dialog.submit.hasAttribute('disabled')).ok('Save waits for a change');
});

it('UT-EDIT-01-F1', 'Not for visitors', async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.stranger, `/playlists/${pl.public.id}`);
  await t.expect(page.heading.innerText).eql(`Shown ${RUN}`);
  await t.expect(page.editDetails.exists).notOk();
});
