/** UT-SIGN-01 Sign up (UI-Test-Design.md §11.2). Accounts made here are deleted after each test. */
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, newUsername, PW, RUN } = require('../../support/data');
const S = require('../../support/session');
const { block, unblock } = require('../../support/network');
const { SignupPage } = require('../../pages/auth.pages');
const { ProfilePage } = require('../../pages/app.pages');
const L = require('../../support/locators');

const page = new SignupPage();

fixture('UT-SIGN-01 Sign up').page(`${env.UI_URL}/login`);
const it = cases();

const valid = (t, extra = {}) => {
  const username = newUsername(t);
  return { name: 'Sofía López', username, email: `${username}@example.com`, password: PW, ...extra };
};

it('UT-SIGN-01-H1', 'Sign up with every field', async (t) => {
  const values = valid(t, { country: 'Mexico' });
  await page.open();
  await page.fill(values);
  await t.click(page.submit);
  await S.expectPath(t, '/');
  await t.expect(L.heading(/^Good (morning|afternoon|evening), Sofía$/).exists).ok();
  const profile = await new ProfilePage().open(values.username);
  await t.expect(profile.handle.innerText).eql(`@${values.username} · Mexico`);
});

it('UT-SIGN-01-H2', 'Country is optional', async (t) => {
  await page.open();
  await page.fill(valid(t));
  await t.click(page.submit);
  await S.expectPath(t, '/');
});

it('UT-SIGN-01-H3', 'Username suggested from the name', async (t) => {
  await page.open();
  await t.typeText(page.name, 'Sofía López');
  await t.expect(page.username.value).eql('sofia.lopez');
});

it('UT-SIGN-01-H4', 'An edited username stays', async (t) => {
  await page.open();
  await t.typeText(page.name, 'Ana');
  await t.typeText(page.username, `mine${RUN}`, { replace: true });
  await t.typeText(page.name, ' García');
  await t.expect(page.username.value).eql(`mine${RUN}`);
});

it('UT-SIGN-01-H5', 'Countries load', async (t) => {
  await page.open();
  await t.expect(page.countryOptions.count).gt(100);
  await t.expect(page.countryOptions.nth(0).innerText).eql('Choose a country');
  await t.expect(page.countryOptions.withExactText('Mexico').exists).ok();
});

it('UT-SIGN-01-H6', 'Link to log in', async (t) => {
  await page.open();
  await t.click(page.logInLink);
  await S.expectPath(t, '/login');
});

it('UT-SIGN-01-I1', 'Username format, on blur', async (t) => {
  await page.open();
  await t.typeText(page.username, 'Ab');
  await page.blur();
  await t.expect(page.errors.username.innerText).eql('Use 3–30 characters: a–z, 0–9, dots and underscores.');
  await t.expect(page.username.getAttribute('aria-invalid')).eql('true');
});

it('UT-SIGN-01-I2', "Username can't exceed 30", async (t) => {
  await page.open();
  await t.typeText(page.username, 'a'.repeat(35));
  await t.expect(page.username.value).eql('a'.repeat(30));
});

it('UT-SIGN-01-I3', 'Email format, on blur', async (t) => {
  await page.open();
  await t.typeText(page.email, 'sofia@');
  await page.blur();
  await t.expect(page.errors.email.innerText).eql('Enter an email address like name@example.com.');
});

it('UT-SIGN-01-I4', 'Short password, on blur', async (t) => {
  await page.open();
  await t.typeText(page.password, 'short');
  await page.blur();
  await t.expect(page.errors.password.innerText).eql('Use at least 8 characters.');
});

it('UT-SIGN-01-I5', 'Long password, on blur', async (t) => {
  await page.open();
  await t.typeText(page.password, 'p'.repeat(73), { paste: true });
  await page.blur();
  await t.expect(page.errors.password.innerText).eql('Use at most 72 characters.');
});

it('UT-SIGN-01-I6', 'Username taken', async (t) => {
  const taken = data().users.owner.username;
  await page.open();
  await page.fill({ ...valid(t), username: taken });
  await t.click(page.submit);
  await t.expect(page.errors.username.innerText).eql(`That username is taken. Try ${taken}2.`);
  await S.expectPath(t, '/signup');
});

it('UT-SIGN-01-I7', 'Email taken', async (t) => {
  await page.open();
  await page.fill({ ...valid(t), email: data().users.owner.email });
  await t.click(page.submit);
  await t.expect(page.errors.email.innerText).eql('An account with this email exists. Log in instead?');
  await t.click(L.link('Log in instead?'));
  await S.expectPath(t, '/login');
});

it('UT-SIGN-01-I8', 'Markup in the name', async (t) => {
  await t.setNativeDialogHandler(() => true);
  await page.open();
  await page.fill({ ...valid(t), name: `<b>Bold</b> ${RUN}` });
  await t.click(page.submit);
  await S.expectPath(t, '/');
  await t.expect(L.heading(/, <b>Bold<\/b>$/).exists).ok('the greeting shows the markup as text');
  await t.expect(await t.getNativeDialogHistory()).eql([]);
});

it('UT-SIGN-01-E1', 'Submit an empty form', async (t) => {
  await page.open();
  await t.click(page.submit);
  await t.expect(page.errors.name.innerText).eql('Enter your name.');
  await t.expect(page.errors.username.exists).ok();
  await t.expect(page.errors.email.exists).ok();
  await t.expect(page.errors.password.exists).ok();
  await t.expect(page.name.focused).ok();
});

it('UT-SIGN-01-E2', 'Name only spaces', async (t) => {
  await page.open();
  await t.typeText(page.name, '   ');
  await page.blur();
  await t.expect(page.errors.name.innerText).eql('Enter your name.');
});

it('UT-SIGN-01-U1', 'Already signed in', async (t) => {
  await S.fastLogin(t, await fresh(t), '/signup');
  await S.expectPath(t, '/');
});

it('UT-SIGN-01-R1', 'API unreachable on submit', { tags: ['intercept'] }, async (t) => {
  const values = valid(t);
  await page.open();
  await page.fill(values);
  await block(t, '*/api/v1/users');
  await t.click(page.submit);
  await t.expect(page.banner.innerText).eql("Can't reach the server. Check your connection.");
  await t.expect(page.username.value).eql(values.username);
  await t.expect(page.email.value).eql(values.email);
  await unblock(t);
});

it('UT-SIGN-01-R2', "Countries don't load", { tags: ['intercept'], priority: 'p3' }, async (t) => {
  await page.open(); // the app is loaded; now open Sign up again with the countries blocked
  await block(t, '*/api/v1/reference/countries*');
  await page.open();
  await page.fill(valid(t));
  await t.expect(page.countryOptions.count).eql(1);
  await t.expect(page.countryOptions.nth(0).innerText).eql('Choose a country');
  await t.click(page.submit);
  await S.expectPath(t, '/');
  await unblock(t);
});
