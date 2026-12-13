import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { label, normalizePath, parseConfig, renamePaths, reorder } from '../src/model';
const a = { id: 'a', path: 'src/one.ts' }, b = { id: 'b', path: 'docs' }, c = { id: 'c', path: 'index.ts' };
test('config round-trips portable relative paths and trims aliases', () => {
  const config = parseConfig(JSON.stringify({ version: 1, bookmarks: [{ ...a, path: 'src/./one.ts', alias: ' Main ' }, { ...b, alias: '  ' }] }));
  assert.deepEqual(config.bookmarks, [{ ...a, alias: 'Main' }, b]);
  assert.equal(label(config.bookmarks[0], 'project'), 'Main');
  assert.equal(label(b, 'project'), 'docs');
  assert.equal(label({ id: 'root', path: '.' }, 'project'), 'project');
});
test('invalid and escaping paths, versions, duplicate ids and targets are rejected', () => {
  for (const path of ['../secret', 'src/../../secret', '/tmp/file', 'C:/file', 'a\\b', '']) assert.throws(() => normalizePath(path));
  for (const value of [{}, { version: 2, bookmarks: [] }, { version: 1, bookmarks: [a, a] }, { version: 1, bookmarks: [a, { ...a, id: 'other' }] }, { version: 1, bookmarks: [{ ...a, alias: 42 }] }]) assert.throws(() => parseConfig(JSON.stringify(value)));
  assert.throws(() => parseConfig('{ broken'));
});
test('reorder preserves selected order and supports end and self drops', () => {
  assert.deepEqual(reorder([a, b, c], ['c'], 'a'), [c, a, b]);
  assert.deepEqual(reorder([a, b, c], ['a']), [b, c, a]);
  assert.deepEqual(reorder([a, b, c], ['b', 'a']), [c, a, b]);
  assert.deepEqual(reorder([a, b, c], ['a'], 'a'), [a, b, c]);
});
test('rename updates descendants without changing aliases or sibling prefixes', () => {
  const bookmarks = [{ ...a, alias: 'Main' }, b, { id: 'd', path: 'src-other/one.ts' }];
  assert.deepEqual(renamePaths(bookmarks, 'src', 'lib'), [{ ...a, path: 'lib/one.ts', alias: 'Main' }, b, bookmarks[2]]);
  assert.equal(renamePaths([a], a.path, 'two.ts')[0].path, 'two.ts');
});
test('web bookmarks preserve encoded URLs, use the URL as a fallback label, and survive path renames', () => {
  const url = 'https://example.com/a%2Fb?search=x%26y#guide';
  const link = { id: 'link', url };
  const config = parseConfig(JSON.stringify({ version: 1, bookmarks: [a, { ...link, url: ` ${url} ` }] }));
  assert.deepEqual(config.bookmarks, [a, link]);
  assert.equal(label(link, 'project'), url);
  assert.equal(label({ ...link, alias: 'Guide' }, 'project'), 'Guide');
  assert.deepEqual(renamePaths(config.bookmarks, '.', 'new-root'), [{ ...a, path: 'new-root/src/one.ts' }, link]);
});
test('web bookmarks require exactly one target and a full HTTP or HTTPS URL', () => {
  for (const url of ['example.com', 'https:example.com', 'https:///example.com', 'http://', 'https://bad host', 'file:///tmp/file', 'command:workbench.action.reloadWindow']) {
    assert.throws(() => parseConfig(JSON.stringify({ version: 1, bookmarks: [{ id: 'link', url }] })), /full web URL/);
  }
  const url = 'http://localhost:3000/docs';
  for (const bookmarks of [[{ ...a, url }], [{ id: 'link' }], [{ id: 'a', url }, { id: 'b', url }], [a, { id: a.id, url }]]) {
    assert.throws(() => parseConfig(JSON.stringify({ version: 1, bookmarks })));
  }
});
