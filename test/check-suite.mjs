import { readdirSync } from 'node:fs';

const files = readdirSync(new URL('./', import.meta.url));
if (!files.some(file => file.endsWith('.test.ts'))) {
  throw new Error('No test files found. Restore the test suite before running npm test.');
}
