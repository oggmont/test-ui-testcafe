/** S1 Login and S2 Sign up. */
const { t } = require('testcafe');
const L = require('../support/locators');
const { open } = require('../support/session');
const { fieldError } = require('./components');

class LoginPage {
  constructor() {
    this.heading = L.heading('Log in', { level: 1 });
    this.form = L.role('form', { name: 'Log in' });
    const q = L.inside(this.form);
    this.username = q.role('textbox', { name: 'Username or email' });
    this.password = q.label('Password', { selector: 'input' });
    this.submit = q.role('button', { name: /^(Log in|Logging in…)$/ });
    this.showPassword = q.role('button', { name: 'Show password' });
    this.hidePassword = q.role('button', { name: 'Hide password' });
    this.banner = q.role('alert');
    this.tryAgain = q.role('button', { name: 'Try again' });
    this.usernameError = fieldError(this.username);
    this.passwordError = fieldError(this.password);
    this.signUpLink = L.link('Create an account →');
  }

  async open() {
    await open(t, '/login');
    await t.expect(this.heading.exists).ok();
    return this;
  }

  async fill(username, password) {
    if (username) await t.typeText(this.username, username, { replace: true, paste: true });
    if (password) await t.typeText(this.password, password, { replace: true, paste: true });
  }

  async logIn(username, password) {
    await this.fill(username, password);
    await t.click(this.submit);
  }
}

class SignupPage {
  constructor() {
    this.heading = L.heading('Create your account', { level: 1 });
    this.form = L.role('form', { name: 'Create your account' });
    const q = L.inside(this.form);
    this.name = q.role('textbox', { name: 'Name' });
    this.username = q.role('textbox', { name: 'Username' });
    this.email = q.role('textbox', { name: 'Email' });
    this.password = q.label('Password', { selector: 'input' });
    // The label is "Country (optional)"; browsers and DTL join its two text nodes differently.
    this.country = q.role('combobox', { name: /^Country/ });
    this.countryOptions = this.country.find('option');
    this.submit = q.role('button', { name: /^(Create account|Creating account…)$/ });
    this.banner = q.role('alert');
    this.logInLink = L.link('Log in →');
    this.errors = {
      name: fieldError(this.name),
      username: fieldError(this.username),
      email: fieldError(this.email),
      password: fieldError(this.password),
    };
  }

  async open() {
    await open(t, '/signup');
    await t.expect(this.heading.exists).ok();
    return this;
  }

  /** Fill what's given; `country` is the option's text (e.g. "Mexico"). */
  async fill({ name, username, email, password, country } = {}) {
    if (name != null) await t.typeText(this.name, name, { replace: true, paste: true });
    if (username != null) await t.typeText(this.username, username, { replace: true, paste: true });
    if (email != null) await t.typeText(this.email, email, { replace: true, paste: true });
    if (password != null) await t.typeText(this.password, password, { replace: true, paste: true });
    if (country) {
      await t.expect(this.countryOptions.withExactText(country).exists).ok();
      await t.click(this.country).click(this.countryOptions.withExactText(country));
    }
  }

  async blur() {
    await t.pressKey('tab');
  }
}

module.exports = { LoginPage, SignupPage };
