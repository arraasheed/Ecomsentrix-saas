import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const cwd = process.cwd();

function runGit(args) {
  return execFileSync('git', ['-c', `safe.directory=${cwd}`, ...args], {
    cwd,
    encoding: 'utf8',
  }).trim();
}

function tryGit(args) {
  try {
    return runGit(args);
  } catch {
    return '';
  }
}

const safeDirs = tryGit(['config', '--global', '--get-all', 'safe.directory'])
  .split(/\r?\n/)
  .filter(Boolean);
if (!safeDirs.includes(cwd)) {
  tryGit(['config', '--global', '--add', 'safe.directory', cwd]);
}

if (!existsSync(resolve(cwd, '.git'))) {
  try {
    runGit(['init', '-b', 'main']);
  } catch {
    runGit(['init']);
  }
}

if (!tryGit(['config', '--get', 'user.name'])) {
  runGit(['config', 'user.name', 'Ecomsentrix']);
}
if (!tryGit(['config', '--get', 'user.email'])) {
  runGit(['config', 'user.email', 'ahmedbijoybd@gmail.com']);
}

const status = runGit(['status', '--porcelain']);
if (status.length > 0) {
  runGit(['add', '-A']);
  const timestamp = new Date().toISOString();
  runGit(['commit', '-m', `backup: pre-session snapshot ${timestamp}`]);
  const hash = tryGit(['rev-parse', '--short', 'HEAD']);
  console.log(`Git backup created: ${hash || 'committed'} (${timestamp})`);
} else {
  const hash = tryGit(['rev-parse', '--short', 'HEAD']);
  console.log(`Git backup clean: ${hash || 'no commits yet'}`);
}
