import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('V0.8 UI imports every inventory helper it calls', async () => {
  const html=await readFile(new URL('../public/v08/index.html', import.meta.url),'utf8');
  const importLine=html.match(/import \{([^}]+)\} from '\.\/inventory\.js(?:\?[^']+)?';/);
  assert.ok(importLine,'inventory module import must exist');
  const imported=new Set(importLine[1].split(',').map(name=>name.trim()));
  assert.ok(imported.has('getAvailableStock'),'getAvailableStock must be imported');
  assert.match(html,/function available\(name\)\{return getAvailableStock\(name,state\.dishes,state\.foods\)\}/);
  assert.ok(imported.has('consumeDish'),'consumeDish must be imported');
  assert.match(html,/const result=consumeDish\(\{\.\.\.d,items:nextItems\},state\.dishes,state\.foods\)/);
});

