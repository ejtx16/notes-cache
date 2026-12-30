// Creates or updates the local database. Input is off so it never stops to ask.
import { execSync } from 'node:child_process';

execSync('cf d1 migrations apply 00000000-0000-4000-8000-000000000001 --local', {
  stdio: ['ignore', 'inherit', 'inherit'],
});
