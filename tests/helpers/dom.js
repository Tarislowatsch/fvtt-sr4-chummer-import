/**
 * Lets pending promise chains and timers of event handlers finish.
 *
 * @returns {Promise<void>}
 */
export async function settle() {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

/**
 * @param {HTMLInputElement | null} input
 * @param {Array<File | { name: string, text: () => Promise<string> }>} files
 * @returns {Promise<void>}
 */
export async function chooseInputFiles(input, files) {
  if (!input) throw new Error('file input not found in the rendered template');
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new Event('change'));
  await settle();
}
