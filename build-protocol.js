import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const iface_files = fs.globSync('protocol/iface/**/*.iface.ts').sort();

if (iface_files.length === 0) {
    console.error('No protocol .iface.ts files found.');
    process.exit(1);
}

const ti_files = iface_files.map((f) => f.replace(/\.iface\.ts$/, '.iface-ti.ts'));

const needs_build =
    ti_files.some((f) => !fs.existsSync(f)) ||
    Math.max(...iface_files.map((f) => fs.statSync(f).mtimeMs)) >
    Math.min(...ti_files.map((f) => fs.statSync(f).mtimeMs));

if (needs_build) {
    console.log('Building protocol...');
    execFileSync('npx', ['ts-interface-builder', ...iface_files], { stdio: 'inherit' });
}
