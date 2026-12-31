// Creates or updates the local database. Input is off so it never stops to ask.
import { execSync } from 'node:child_process';

execSync('cf d1 migrations apply 6a6fd7f8-7a4e-4fb3-872f-69e35956d659 --local', {
  stdio: ['ignore', 'inherit', 'inherit'],
});
