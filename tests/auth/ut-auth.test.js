/** UT-AUTH-01 Log in · UT-AUTH-02 Log out · UT-AUTH-03 Session (UI-Test-Design.md §11.1). */
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { fresh, RUN, MISSING } = require('../../support/data');
const { TestUser } = require('../../support/users');
const S = require('../../support/session');
const { block, unblock, pressEnter, pathInNewTab } = require('../../support/network');
const { LoginPage } = require('../../pages/auth.pages');
const { SongsPage, ProfilePage } = require('../../pages/app.pages');
const { Header, TabBar, States } = require('../../pages/components');
const L = require('../../support/locators');

const WRONG = "That username and password don't match. Check them and try again.";
const login = new LoginPage();
const header = new Header();

fixture('UT-AUTH-01 Log in').page(`${env.UI_URL}/login`);
let it = cases();

it('UT-AUTH-01-H1', 'Log in with the username', async (t) => {
  const me = await fresh(t);
  await login.open();
  await login.logIn(me.username, me.password);
  await S.expectPath(t, '/');
  await t.expect(L.heading(/^Good (morning|afternoon|evening), Sofía$/).exists).ok();
  await t.expect(header.accountMenu.exists).ok();
});

it('UT-AUTH-01-H2', 'Log in with the email', async (t) => {
  const me = await fresh(t);
  await login.open();
  await login.logIn(me.email, me.password);
  await S.expectPath(t, '/');
  await t.expect(header.accountMenu.exists).ok();
});

it('UT-AUTH-01-H3', 'Enter submits', async (t) => {
  const me = await fresh(t);
  await login.open();
  await login.fill(me.username, me.password);
  await t.click(login.password);
  await pressEnter(t);
  await S.expectPath(t, '/');
});

it('UT-AUTH-01-H4', 'Back to where you were going', async (t) => {
  const me = await fresh(t);
  await S.open(t, '/songs?q=come+together');
  await S.expectPath(t, '/login');
  await login.logIn(me.username, me.password);
  await S.expectPath(t, '/songs?q=come+together');
  await t.expect(new SongsPage().search.value).eql('come together');
});

it('UT-AUTH-01-H5', 'Show and hide the password', async (t) => {
  await login.open();
  await t.typeText(login.password, `Test-pass-${RUN}`);
  await t.click(login.showPassword);
  await t.expect(login.password.getAttribute('type')).eql('text');
  await t.click(login.hidePassword);
  await t.expect(login.password.getAttribute('type')).eql('password');
});

it('UT-AUTH-01-H6', 'Link to sign up', async (t) => {
  await login.open();
  await t.click(login.signUpLink);
  await S.expectPath(t, '/signup');
  await t.expect(L.heading('Create your account').exists).ok();
});

it('UT-AUTH-01-I1', 'Wrong password', async (t) => {
  const me = await fresh(t);
  await login.open();
  await login.logIn(me.username, `wrong-${RUN}`);
  await t.expect(login.banner.innerText).eql(WRONG);
  await S.expectPath(t, '/login');
  await t.expect(login.submit.innerText).eql('Log in');
  // The fields are editable again.
  await t.typeText(login.username, 'x').expect(login.username.value).eql(`${me.username}x`);
});

it('UT-AUTH-01-I2', 'Unknown user', async (t) => {
  await login.open();
  await login.logIn(MISSING, `Test-pass-${RUN}`);
  await t.expect(login.banner.innerText).eql(WRONG);
});

it('UT-AUTH-01-I3', "Username field doesn't auto-capitalize", { priority: 'p3' }, async (t) => {
  await login.open();
  await t.expect(login.username.getAttribute('autocapitalize')).eql('none');
  await t.expect(login.username.getAttribute('autocorrect')).eql('off');
  await t.expect(login.username.getAttribute('spellcheck')).eql('false');
});

it('UT-AUTH-01-E1', 'Both empty', { knownIssue: 'F-01' }, async (t) => {
  await login.open();
  await t.click(login.submit);
  await t.expect(login.usernameError.innerText).eql('Enter your username or email.');
  await t.expect(login.passwordError.innerText).eql('Enter your password.');
  await t.expect(login.username.focused).ok();
  await t.expect(login.banner.exists).notOk();
});

it('UT-AUTH-01-E2', 'Username only spaces', async (t) => {
  await login.open();
  await login.fill('   ', `Test-pass-${RUN}`);
  await t.click(login.submit);
  await t.expect(login.usernameError.innerText).eql('Enter your username or email.');
});

it('UT-AUTH-01-E3', 'Password empty', async (t) => {
  await login.open();
  await login.fill(`t${RUN}.someone`);
  await t.click(login.submit);
  await t.expect(login.passwordError.innerText).eql('Enter your password.');
  await t.expect(login.usernameError.exists).notOk();
});

it('UT-AUTH-01-U1', 'Already signed in', async (t) => {
  const me = await fresh(t);
  await S.fastLogin(t, me, '/login');
  await S.expectPath(t, '/');
});

it('UT-AUTH-01-R1', 'API unreachable', { tags: ['intercept'] }, async (t) => {
  const me = await fresh(t);
  await login.open();
  await block(t, '*/api/v1/auth/login*');
  await login.logIn(me.username, me.password);
  await t.expect(login.banner.innerText).contains("Can't reach Runlist right now.");
  await t.expect(login.tryAgain.exists).ok();
  await unblock(t);
  await t.click(login.tryAgain);
  await S.expectPath(t, '/');
});

it(
  'UT-AUTH-01-L1',
  'Rate limit',
  { tags: ['prodimage', 'serial'], timeouts: { pageLoadTimeout: 30_000 } },
  async (t) => {
    const me = await fresh(t);
    await t.navigateTo(`${env.PROD_IMAGE_URL}/login`);
    let text = '';
    for (let i = 0; i < 21 && !/429/.test(text); i += 1) {
      await login.logIn(me.username, `wrong-${RUN}`);
      await t.expect(login.banner.exists).ok().expect(login.submit.innerText).eql('Log in');
      text = await login.banner.innerText;
    }
    await t.expect(text).notContains(WRONG);
    // Today's text (Q-UT-01): nginx answers 429 with HTML.
    await t.expect(text).contains('Request failed with status 429');
    // nginx blocks this IP for a minute: let it pass before other prodimage cases.
    await t.wait(61_000);
  },
);

// ---- UT-AUTH-02 ----------------------------------------------------------------------------------

fixture('UT-AUTH-02 Log out').page(`${env.UI_URL}/login`);
it = cases();

it('UT-AUTH-02-H1', 'Log out from the account menu', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await header.logOutFromMenu();
  await S.expectPath(t, '/login');
  await t.expect(await S.refreshToken()).eql(null);
});

it('UT-AUTH-02-H2', 'The account menu says who you are', async (t) => {
  const me = await fresh(t);
  await S.fastLogin(t, me, '/');
  await header.openAccountMenu();
  await t.expect(header.menuLabel.innerText).contains('Sofía López');
  await t.expect(header.menuLabel.innerText).contains(`@${me.username}`);
});

it('UT-AUTH-02-H3', 'Back after logging out', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await header.logOutFromMenu();
  await S.expectPath(t, '/login');
  await t.eval(() => window.history.back());
  await S.expectPath(t, '/login');
  await t.expect(header.accountMenu.exists).notOk();
});

it('UT-AUTH-02-H4', 'Log out on a phone', { viewport: 'phone' }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.click(new TabBar().tab('Me'));
  await t.click(new ProfilePage().logOut);
  await S.expectPath(t, '/login');
});

it('UT-AUTH-02-U1', "The old session can't be used", async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(header.accountMenu.exists).ok();
  const kept = await S.refreshToken();
  await header.logOutFromMenu();
  await S.expectPath(t, '/login');
  await S.setRefreshToken(kept);
  await S.open(t, '/');
  await S.expectPath(t, '/login');
});

// ---- UT-AUTH-03 ----------------------------------------------------------------------------------

fixture('UT-AUTH-03 Session').page(`${env.UI_URL}/login`);
it = cases();
const songs = new SongsPage();

it('UT-AUTH-03-H1', 'Reload keeps you signed in', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(songs.heading.exists).ok();
  await S.reload();
  await t.expect(songs.heading.exists).ok();
  await S.expectPath(t, '/songs');
  await t.expect(header.accountMenu.exists).ok();
});

it('UT-AUTH-03-H2', 'No tokens in localStorage', async (t) => {
  const me = await fresh(t);
  await login.open();
  await login.logIn(me.username, me.password);
  await S.expectPath(t, '/');
  await t.expect(header.accountMenu.exists).ok();
  const local = await S.localKeys();
  await t.expect(local.filter((k) => /token/i.test(k))).eql([], `localStorage keys: ${local}`);
  const session = await S.sessionKeys();
  await t.expect(session.filter((k) => k.startsWith('runlist.'))).eql([S.REFRESH_KEY]);
});

it('UT-AUTH-03-U1', 'A new tab starts signed out', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(header.accountMenu.exists).ok();
  const path = await pathInNewTab(t, `${env.UI_URL}/`);
  await t.expect(path).eql('/login', 'the new tab');
  await S.reload();
  await t.expect(header.accountMenu.exists).ok();
  await S.expectPath(t, '/songs');
});

it('UT-AUTH-03-U2', 'Ended session', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(header.accountMenu.exists).ok();
  await S.setRefreshToken('bogus');
  await S.reload();
  await S.expectPath(t, '/login');
});

it('UT-AUTH-03-U3', 'Session ends while you work', async (t) => {
  const me = await fresh(t);
  await S.fastLogin(t, me, '/songs');
  await t.expect(header.accountMenu.exists).ok();
  await TestUser.revoke(await S.refreshToken());
  await S.reload();
  await S.expectPath(t, '/login');
  await login.logIn(me.username, me.password);
  await S.expectPath(t, '/songs');
});

it('UT-AUTH-03-R1', 'Session check fails', { tags: ['intercept'] }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(songs.heading.exists).ok();
  await block(t, '*/api/v1/me');
  await S.reload();
  const state = new States();
  await t.expect(state.errorMessage.innerText).contains("We couldn't check your session.");
  await unblock(t);
  await t.click(state.tryAgain);
  await t.expect(songs.heading.exists).ok();
  await S.expectPath(t, '/songs');
});
