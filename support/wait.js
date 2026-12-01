/**
 * Wait for a condition outside the browser (an API state), never a fixed sleep (§4.7).
 * Returns the last value of `fn` once `until(value)` holds, or the last value at the timeout.
 */
async function eventually(fn, until = Boolean, { timeout = 10_000, interval = 250 } = {}) {
  const deadline = Date.now() + timeout;
  let value = await fn();
  while (!until(value) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, interval));
    value = await fn();
  }
  return value;
}

module.exports = { eventually };
