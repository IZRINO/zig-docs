import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from 'cheerio';

let runtimePromise;
const fixtures = new WeakMap();
async function officialRuntime() {
  const { loadRuntime } = await import('../scripts/lib/std-runtime.mjs');
  return (runtimePromise ??= loadRuntime());
}

async function symbolFixture(runtime) {
  if (fixtures.has(runtime)) return fixtures.get(runtime);
  const { pageId, symbolTargets } =
    await import('../scripts/lib/std-render.mjs');
  const pages = new Map(
    [...runtime.roots.keys()].map((path) => [path, pageId(path)]),
  );
  const anchors = new Map(
    [...runtime.declarations.keys()].map((id) => [id, `declaration-${id}`]),
  );
  const fixture = {
    pages,
    anchors,
    targets: symbolTargets(runtime, pages, anchors),
  };
  fixtures.set(runtime, fixture);
  return fixture;
}

async function chineseDeclaration(source, translations, name) {
  const { loadRuntime } = await import('../scripts/lib/std-runtime.mjs');
  const { collectCommentUnits, translateSources, writeTar } =
    await import('../scripts/lib/comments.mjs');
  const { createTokenizer } = await import('../scripts/lib/tokenizer.mjs');
  const { renderDeclaration, rewriteLinks } =
    await import('../scripts/lib/std-render.mjs');
  const path = 'std/std.zig';
  const files = new Map([
    [path, Buffer.from(`pub const fixture = true;\n${source}`)],
  ]);
  const tokenizer = await createTokenizer();
  const { units, groups } = collectCommentUnits(files, tokenizer);
  const localized = translateSources(
    files,
    groups,
    Object.fromEntries(
      units.map(({ id, source }) => [id, translations[source]]),
    ),
    tokenizer,
  );
  const version = '0.17.1';
  const runtime = await loadRuntime(writeTar(localized), version);
  const { pages, anchors, targets } = await symbolFixture(runtime);
  const declaration = runtime.declarations.get(runtime.findDeclaration(name));
  assert.ok(declaration, `Missing fixture declaration: ${name}`);
  const fragment = renderDeclaration(
    runtime,
    declaration,
    runtime.roots.get(path),
    'zh-cn',
    anchors,
  );
  return load(
    rewriteLinks(fragment, targets, pages, 'zh-cn', new Set(), version),
    null,
    false,
  );
}

test('Chinese standard library prose keeps full-width punctuation outside a rendered external link', async () => {
  const url =
    'https://sourceware.org/gdb/onlinedocs/gdb/Separate-Debug-Files.html';
  const original = `See ${url}.`;
  const $ = await chineseDeclaration(
    `/// ${original}\npub const separate_debug_files = true;\n`,
    { [original]: `参见 ${url}。` },
    'std.separate_debug_files',
  );
  const prose = $('.api-description p');
  assert.equal(prose.find('a').attr('href'), url);
  assert.equal(prose.find('a').text(), url);
  assert.equal(prose.text(), `参见 ${url}。`);
  assert.equal(prose.contents().last().text(), '。');
});

test('Chinese prose links URLs directly after a full-width colon or Han text without touching code or explicit links', async () => {
  const topic =
    'https://en.wikipedia.org/wiki/Specials_(Unicode_block)#Replacement_character';
  const query = 'http://example.org/search?q=example%20term&limit=2';
  const wrapped = 'https://example.org/spec';
  const explicit = 'https://example.org/reference';
  const original = [
    `See: ${topic}.`,
    `Compare ${query}.`,
    `Read ${wrapped}.`,
    `Keep \`${topic}\` and [reference](${explicit}).`,
    '```',
    topic,
    '```',
  ];
  const translated = [
    `参见：${topic}。`,
    `对照${query}，并查看下方示例。`,
    `阅读《${wrapped}》。`,
    `保留 \`${topic}\` 和[参考资料](${explicit})。`,
    '```',
    topic,
    '```',
  ];
  const $ = await chineseDeclaration(
    `${original.map((line) => `/// ${line}`).join('\n')}\npub const url_example = true;\n`,
    { [original.join('\n')]: translated.join('\n') },
    'std.url_example',
  );
  const prose = $('.api-description');
  assert.deepEqual(
    prose
      .find('a')
      .map((_, link) => [[$(link).attr('href'), $(link).text()]])
      .get(),
    [
      [topic, topic],
      [query, query],
      [wrapped, wrapped],
      [explicit, '参考资料'],
    ],
  );
  assert.equal(prose.find('code').first().text(), topic);
  assert.equal(prose.find('pre').text().trim(), topic);
});

test('only exactly three slashes introduce API documentation in translated Zig sources', async () => {
  const source = [
    '//// Expect an element.',
    'pub const four = 4;',
    '///// Expect a sequence.',
    'pub const five = 5;',
    '/// / A real documentation line.',
    'pub const three = 3;',
  ].join('\n');
  const translations = {
    '/ Expect an element.': '/ 预期一个元素。',
    'Expect an element.': '预期一个元素。',
    '// Expect a sequence.': '// 预期为序列。',
    'Expect a sequence.': '预期为序列。',
    '/ A real documentation line.': '/ 有效的文档注释。',
  };
  const descriptions = await Promise.all(
    ['four', 'five', 'three'].map(async (declaration) => {
      const $ = await chineseDeclaration(
        `${source}\n`,
        translations,
        `std.${declaration}`,
      );
      return $('.api-description p')
        .map((_, paragraph) => $(paragraph).text())
        .get();
    }),
  );
  assert.deepEqual(descriptions, [[], [], ['/ 有效的文档注释。']]);
});

test('rewrite links resolves symbols and records upstream missing targets', async () => {
  const { rewriteLinks } = await import('../scripts/lib/std-render.mjs');
  const issues = new Set();
  const map = new Map([['std.Io.Writer', 'std/Io/Writer']]);
  const html = rewriteLinks(
    '<p><a href="#std.Io.Writer">Writer</a><a href="#std.root">root</a></p>',
    map,
    new Map(),
    'en',
    issues,
  );
  assert.match(html, /\/zig-docs\/en\/std\/Io\/Writer\/#std.Io.Writer/);
  assert.match(
    html,
    /https:\/\/ziglang.org\/documentation\/0.17.0\/std\/#std.root/,
  );
  assert.deepEqual([...issues], ['std.root']);
});

test('module paths keep the root namespace at the standard library entry', async () => {
  const { pageId } = await import('../scripts/lib/std-render.mjs');
  assert.equal(pageId('std/std.zig'), 'std');
  assert.equal(pageId('std/Io/Writer.zig'), 'std/Io/Writer');
});

test('same-name declarations receive distinct stable anchors without losing records', async () => {
  const { declarationAnchors } = await import('../scripts/lib/std-render.mjs');
  const entries = [
    { id: 4, fqn: 'std.example.foo', sourceLine: 17 },
    { id: 8, fqn: 'std.example.foo', sourceLine: 32 },
    { id: 9, fqn: 'std.example.bar', sourceLine: 41 },
  ];
  assert.deepEqual(
    [...declarationAnchors(entries)],
    [
      [4, 'std.example.foo'],
      [8, 'std.example.foo--L32'],
      [9, 'std.example.bar'],
    ],
  );
});

test('official exported aliases resolve to the function rather than a same-name source module', async () => {
  const { pageId } = await import('../scripts/lib/std-render.mjs');
  const runtime = await officialRuntime();
  const { anchors, targets } = await symbolFixture(runtime);
  for (const name of ['std.math.log1p', 'std.math.complex.abs']) {
    const sourcePath = `${name.replaceAll('.', '/')}.zig`;
    const functionName = name.split('.').at(-1);
    const declaration = [...runtime.declarations.values()].find(
      (entry) =>
        entry.sourcePath === sourcePath &&
        entry.name === functionName &&
        entry.category === 3,
    );
    assert.ok(declaration, `Missing fixture function: ${name}`);
    assert.notEqual(declaration.id, runtime.roots.get(sourcePath));
    assert.deepEqual(targets.get(name), {
      page: pageId(sourcePath),
      anchor: anchors.get(declaration.id),
    });
  }
});

test('traversal includes private declarations and members of conditional types and constants', async () => {
  const runtime = await officialRuntime();
  assert.equal(runtime.declarations.size, 37803);
  for (const name of [
    'std.Build.AvailableDeps',
    'std.Build.AvailableOption',
    'std.Build.Cache.DepTokenizer.State',
    'std.Io.File.Permissions.executable_file',
    'std.Io.Operation.DeviceIoControl.Result',
    'std.c.AF.ALG',
  ]) {
    const id = runtime.findDeclaration(name);
    assert.notEqual(id, null, `Official lookup failed: ${name}`);
    assert.ok(runtime.declarations.has(id), `Uncollected declaration: ${name}`);
  }
});

test('conditional members render in the API index and Chinese category labels are localized', async () => {
  const { renderDeclaration } = await import('../scripts/lib/std-render.mjs');
  const runtime = await officialRuntime();
  const { anchors } = await symbolFixture(runtime);
  const declaration = runtime.declarations.get(
    runtime.findDeclaration('std.Io.File.Permissions'),
  );
  const html = renderDeclaration(
    runtime,
    declaration,
    runtime.roots.get(declaration.sourcePath),
    'zh-cn',
    anchors,
  );
  assert.match(html, /class="api-kind">常量</);
  assert.match(html, /class="api-members"/);
  assert.match(html, /<code>executable_file<\/code>/);
  assert.match(html, /<code>toMode<\/code>/);
});

test('alternative namespace paths resolve locally while genuinely missing upstream symbols remain recorded', async () => {
  const { rewriteLinks } = await import('../scripts/lib/std-render.mjs');
  const runtime = await officialRuntime();
  const { anchors, targets } = await symbolFixture(runtime);
  const alternate = 'std.Io.Dir.path.basename';
  const missing = 'std.Target.nvptx.Feature.sm_101';
  assert.equal(targets.has(alternate), false);
  const issues = new Set();
  const html = rewriteLinks(
    `<a href="#${alternate}">basename</a><a href="#${missing}">missing</a>`,
    targets,
    new Map(),
    'en',
    issues,
  );
  const id = runtime.findDeclaration(alternate);
  assert.ok(html.includes(`/zig-docs/en/std/fs/path/#${anchors.get(id)}`));
  assert.deepEqual([...issues], [missing]);
});

test('an officially resolvable but uncollected declaration fails instead of being reported as an upstream broken reference', async () => {
  const { symbolHref } = await import('../scripts/lib/std-runtime.mjs');
  const { symbolTargets } = await import('../scripts/lib/std-render.mjs');
  const runtime = await officialRuntime();
  const { pages, anchors } = await symbolFixture(runtime);
  const incomplete = {
    ...runtime,
    declarations: new Map(runtime.declarations),
  };
  const name = 'std.Build.AvailableDeps';
  incomplete.declarations.delete(runtime.findDeclaration(name));
  assert.throws(() => {
    const targets = symbolTargets(incomplete, pages, anchors);
    symbolHref(name, targets, 'en');
  }, /Officially resolvable symbol was not collected/);
});

test('official source highlighting restores only a missing final newline', async () => {
  const { exactSourceHtml } = await import('../scripts/lib/std-render.mjs');
  assert.equal(
    exactSourceHtml('<b>pub</b> const x = 1;', 'pub const x = 1;\n'),
    '<b>pub</b> const x = 1;\n',
  );
  assert.equal(exactSourceHtml('const x = 1;', 'const x = 1;'), 'const x = 1;');
  assert.equal(
    exactSourceHtml(
      '<b>const</b> x = 1;',
      '// Copyright example\n\nconst x = 1;\n',
    ),
    '<span class="tok-comment">// Copyright example\n\n</span><b>const</b> x = 1;\n',
  );
  assert.throws(
    () => exactSourceHtml('const x = 2;', 'const x = 1;\n'),
    /Source highlighting changes/,
  );
});
