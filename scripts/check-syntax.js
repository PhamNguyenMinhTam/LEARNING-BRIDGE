import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

function* javascriptFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory() && !['node_modules', 'coverage', 'test-results'].includes(entry.name)) {
      yield* javascriptFiles(path);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      yield path;
    }
  }
}

let count = 0;
for (const directory of ['server', 'public', 'scripts', 'test']) {
  for (const path of javascriptFiles(directory)) {
    const result = spawnSync(process.execPath, ['--check', path], { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(1);
    count++;
  }
}
console.log(`Checked syntax of ${count} JavaScript files.`);
