/**
 * Locators (UI-Test-Design.md §7): by role and accessible name first, then label, then text.
 * `data-testid` only for text that has no role or name (a badge, a meta line, a count), never a
 * CSS class: CSS Modules hash class names and they change with every build.
 *
 * Each locator is a TestCafe Selector that runs a DOM Testing Library `queryAll*` query in the
 * page (the library is injected as a client script by .testcaferc.js). A query returns an empty
 * list until something matches, so TestCafe's own waiting applies (`.exists`, `.count`,
 * `.nth(i)`, `.visible`), also when the scope (a section, a dialog, a row) isn't rendered yet.
 * DTL leaves out what's hidden from assistive tech (display:none, aria-hidden), so the header
 * nav and the phone tab bar are told apart for free, and an open modal hides the page behind it.
 */
const { Selector } = require('testcafe');

/** `queryAllBy<kind>` inside `scope` (a Selector; its first match) or the whole document. */
function query(kind, args, scope = null) {
  return Selector(
    () => {
      const dtl = window.TestingLibraryDom;
      if (!dtl) return [];
      const root = scope ? scope() : document.body;
      if (!root) return [];
      return dtl[`queryAllBy${kind}`](root, ...args);
    },
    { dependencies: { kind, args, scope } },
  );
}

const role = (name, options = {}) => query('Role', [name, options]);
const label = (text, options = {}) => query('LabelText', [text, options]);
const text = (value, options = {}) => query('Text', [value, options]);
const testId = (id) => query('TestId', [id]);

/** The same queries scoped to one element (a section, a dialog, a row). */
function inside(scope) {
  return {
    role: (name, options = {}) => query('Role', [name, options], scope),
    label: (value, options = {}) => query('LabelText', [value, options], scope),
    text: (value, options = {}) => query('Text', [value, options], scope),
    testId: (id) => query('TestId', [id], scope),
  };
}

/** Buttons, links and headings by accessible name: exact for a string, or a RegExp. */
const button = (name, options = {}) => role('button', { name, ...options });
const link = (name, options = {}) => role('link', { name, ...options });
const heading = (name, options = {}) => role('heading', { name, ...options });
const dialog = (name) => role('dialog', { name });
const alertDialog = (name) => role('alertdialog', { name });
const menuItem = (name, options = {}) => role('menuitem', { name, ...options });

/** The visible toast (UI-Design.md § Toasts: one at a time, bottom center). */
const toast = Selector('[data-testid="toast"]').filterVisible();
const toastMessage = toast.find('[data-testid="toast-message"]');

/** Any element by CSS, for structural checks (attributes, sizes). Not for finding controls. */
const css = (selector) => Selector(selector);

module.exports = {
  query,
  role,
  label,
  text,
  testId,
  inside,
  button,
  link,
  heading,
  dialog,
  alertDialog,
  menuItem,
  toast,
  toastMessage,
  css,
};
