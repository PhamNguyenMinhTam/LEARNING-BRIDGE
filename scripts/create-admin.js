import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { closePool, createPool } from '../server/config/database.js';
import { ConfigError, readConfig } from '../server/config/env.js';
import { createAuthRepository } from '../server/modules/auth/auth.repository.js';
import { normalizeLoginName } from '../server/modules/auth/auth.service.js';
import { hashPassword, isPasswordInput, maxPasswordBytes, minNewPasswordCharacters } from '../server/utils/password.js';

class ProvisioningError extends Error {}

async function readAdmin() {
  const { stdin, stdout } = process;
  let hidden = false;
  const display = new Writable({
    write(chunk, _encoding, callback) {
      if (hidden) callback();
      else stdout.write(chunk, callback);
    }
  });
  const terminal = createInterface({ input: stdin, output: display, terminal: true, historySize: 0 });
  const cancel = new AbortController();
  terminal.on('SIGINT', () => cancel.abort());
  terminal.on('close', () => cancel.abort());
  const ask = prompt => terminal.question(prompt, { signal: cancel.signal });

  async function passwordPrompt(prompt) {
    hidden = true;
    stdout.write(prompt);
    try {
      return await ask('');
    } finally {
      hidden = false;
      stdout.write('\n');
    }
  }

  try {
    const loginName = normalizeLoginName(await ask('Login name: '));
    const displayName = (await ask('Display name: ')).trim();
    if (!loginName || !displayName || [...displayName].length > 160) {
      throw new ProvisioningError('Enter a valid login name and a display name of up to 160 characters.');
    }
    const password = await passwordPrompt('New password (hidden): ');
    if (!isPasswordInput(password) || [...password].length < minNewPasswordCharacters) {
      throw new ProvisioningError(`Use at least ${minNewPasswordCharacters} characters and at most ${maxPasswordBytes} UTF-8 bytes.`);
    }
    const confirmation = await passwordPrompt('Confirm password (hidden): ');
    if (password !== confirmation) throw new ProvisioningError('Passwords do not match.');
    return { loginName, displayName, passwordHash: await hashPassword(password) };
  } finally {
    terminal.close();
  }
}

let pool;
try {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new ProvisioningError('Admin provisioning requires an interactive terminal.');
  }
  const config = readConfig(process.env);
  const admin = await readAdmin();
  pool = createPool(config.db);
  const result = await createAuthRepository(pool).createInitialAdmin(admin);
  switch (result) {
    case 'admin_exists': throw new ProvisioningError('An admin account already exists. Use a separate recovery procedure.');
    case 'login_in_use': throw new ProvisioningError('That login name is already in use.');
    case 'busy': throw new ProvisioningError('Another provisioning run is in progress. Try again later.');
    case 'created': console.log('Initial admin created.'); break;
  }
} catch (error) {
  if (error instanceof ConfigError || error instanceof ProvisioningError) console.error(error.message);
  else if (error.name === 'AbortError') console.error('Admin provisioning was cancelled.');
  else console.error('Admin provisioning failed. Check local MySQL access and schema setup.');
  process.exitCode = 1;
} finally {
  if (pool) {
    try {
      await closePool(pool);
    } catch {
      console.error('Could not close the database pool cleanly.');
      process.exitCode = 1;
    }
  }
}
