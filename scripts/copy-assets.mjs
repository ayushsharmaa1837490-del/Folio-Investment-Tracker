import { cpSync } from 'node:fs';
cpSync('server/assets', 'dist-server/assets', { recursive: true });
