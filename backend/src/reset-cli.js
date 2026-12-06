#!/usr/bin/env node
/**
 * Delete the persisted alert demo data. Does NOT delete the authority keypair,
 * so previously configured clients keep working.
 *
 *   npm run reset
 */
import fs from 'node:fs';
import { loadConfig } from './config.js';

const config = loadConfig();

if (fs.existsSync(config.alertFile)) {
  fs.rmSync(config.alertFile);
  console.log(`removed ${config.alertFile}`);
} else {
  console.log('nothing to reset');
}

if (process.argv.includes('--keys')) {
  if (fs.existsSync(config.keyFile)) {
    fs.rmSync(config.keyFile);
    console.log(`removed ${config.keyFile} (a new authority identity will be generated)`);
  }
}
