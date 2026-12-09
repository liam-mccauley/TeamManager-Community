import '../../polyfill.js';
import '@testing-library/jest-dom';
import fs from 'fs';
import path from 'path';

// Polyfill HTMLElement Popover API for jsdom
if (typeof HTMLElement !== 'undefined') {
  if (!HTMLElement.prototype.showPopover) {
    HTMLElement.prototype.showPopover = function() {
      this.setAttribute('data-popover-open', 'true');
    };
  }
  if (!HTMLElement.prototype.hidePopover) {
    HTMLElement.prototype.hidePopover = function() {
      this.removeAttribute('data-popover-open');
    };
  }
  if (!HTMLElement.prototype.togglePopover) {
    HTMLElement.prototype.togglePopover = function(force?: boolean) {
      if (force ?? !this.hasAttribute('data-popover-open')) {
        this.showPopover();
      } else {
        this.hidePopover();
      }
    };
  }
}

// Load .env.test, .env.local, and .env into process.env for Vitest
const envFiles = ['.env.test', '.env.local', '.env'];
for (const file of envFiles) {
  const fullPath = path.resolve(process.cwd(), file);
  if (fs.existsSync(fullPath)) {
    const content = fs.readFileSync(fullPath, 'utf-8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}

// HARD SAFETY GUARDRAIL: Automated testing MUST NEVER connect to the production database
if (process.env.DATABASE_URL) {
  const dbUrl = process.env.DATABASE_URL.toLowerCase();
  const isTestDb = dbUrl.includes('test') || dbUrl.includes('sqlite') || dbUrl.includes(':memory:');
  const isProdDb = dbUrl.includes('/teammanager') && !dbUrl.includes('teammanagertest');
  if (isProdDb && !isTestDb) {
    throw new Error(
      `\n❌ [FATAL SAFETY GUARDRAIL] Automated test suite aborted!\n` +
      `DATABASE_URL is pointing to the production database ('teammanager').\n` +
      `Testing is strictly prohibited against production. Ensure DATABASE_URL in .env.local or .env.test points to 'teammanagertest'.\n`
    );
  }
}
