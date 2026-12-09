import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Geist Typography & Font Stack', () => {
  const globalsCssPath = path.resolve(process.cwd(), 'src/app/globals.css');
  const layoutTsxPath = path.resolve(process.cwd(), 'src/app/layout.tsx');

  it('does not contain hardcoded Arial font override in globals.css', () => {
    const content = fs.readFileSync(globalsCssPath, 'utf8');
    expect(content).not.toMatch(/Arial/i);
  });

  it('configures body font to use Geist sans variable with fallback font stack', () => {
    const content = fs.readFileSync(globalsCssPath, 'utf8');
    expect(content).toMatch(/font-family:\s*(var\(--font-sans\)|var\(--font-geist-sans\))/);
  });

  it('loads Geist and Geist_Mono in layout.tsx with correct CSS variable bindings', () => {
    const content = fs.readFileSync(layoutTsxPath, 'utf8');
    expect(content).toContain('variable: "--font-geist-sans"');
    expect(content).toContain('variable: "--font-geist-mono"');
    expect(content).toContain('geistSans.variable');
    expect(content).toContain('geistMono.variable');
  });
});
