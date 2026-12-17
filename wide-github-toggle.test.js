const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');

const context = vm.createContext({
  chrome: {runtime: {onMessage: {addListener() {}}, sendMessage() {}}},
  document: {readyState: 'loading', addEventListener() {}},
});
vm.runInContext(fs.readFileSync(`${__dirname}/wide-github-toggle.js`, 'utf8'), context);

test('review categories split languages from their tests and group non-code files', () => {
  const cases = [
    ['cmd/main.go', ['lang:go']],
    ['cmd/main_test.go', ['lang-test:go', 'test']],
    ['web/app.tsx', ['lang:typescript']],
    ['web/app.spec.tsx', ['lang-test:typescript', 'test']],
    ['web/__tests__/App.vue', ['lang-test:vue', 'test']],
    ['tests/api.go', ['lang-test:go', 'test']],
    ['e2e/login.cy.ts', ['lang-test:typescript', 'test']],
    ['testdata/input.json', ['test']],
    ['api_test.py', ['lang-test:python', 'test']],
    ['packages/web/features/audit/routes.py', ['lang:python']],
    ['src/test/java/FooTest.java', ['lang-test:java', 'test']],
    ['src/main/java/FooIT.java', ['lang-test:java', 'test']],
    ['src/main/java/Latest.java', ['lang:java']],
    ['web/style.scss', ['lang:css']],
    ['web/config.mjs', ['lang:javascript']],
    ['web/widget.svelte', ['lang:svelte']],
    ['web/latest.ts', ['lang:typescript']],
    ['hack/build.sh', ['lang:shell']],
    ['docs/spec.md', ['markdown']],
    ['docs/component.mdx', ['markdown']],
    ['src/main.rs', ['lang:rust']],
    ['tests/api.rs', ['lang-test:rust', 'test']],
    ['go.mod', ['deps']],
    ['go.sum', ['deps']],
    ['web/pnpm-lock.yaml', ['deps']],
    ['requirements-dev.txt', ['deps']],
    ['vendor/github.com/x/y/z.go', ['deps']],
    ['api/v1/service.pb.go', ['generated']],
    ['pkg/apis/zz_generated.deepcopy.go', ['generated']],
    ['proto/service_pb2_grpc.py', ['generated']],
    ['static/app.min.js', ['generated']],
    ['.codecov.yaml', ['config']],
    ['.gitignore', ['config']],
    ['deploy/values.yaml', ['config']],
    ['Dockerfile.dev', ['config']],
    ['Makefile', ['config']],
    ['Jenkinsfile', ['config']],
    ['.github/CODEOWNERS', ['config']],
    ['LICENSE', ['other']],
    ['assets/logo.png', ['other']],
  ];
  for (const [path, expected] of cases) {
    assert.deepEqual(Array.from(context.getTypeKeys(path)), expected, path);
    assert.equal(context.matchesFileCategory(path, 'all'), true, path);
  }
  assert.deepEqual(Array.from(context.getTypeKeys('')), []);
  assert.equal(context.matchesFileCategory('cmd/main.go', 'unknown'), false);
});

test('GitHub generated files are separate from source and test categories', () => {
  for (const path of ['src/generated.go', 'mock_test.go', 'client.ts', 'README.md', 'bindings.rs']) {
    assert.deepEqual(Array.from(context.getTypeKeys(path, true)), ['generated']);
    assert.equal(context.matchesFileCategory(path, 'all', true), true);
    assert.equal(context.matchesFileCategory(path, 'generated', false), false);
  }
});

test('folders group monorepo packages one level deeper and root files together', () => {
  assert.equal(context.getDirectory('api/agenthub/apiname.go'), 'api');
  assert.equal(context.getDirectory('packages/web/src/app.ts'), 'packages/web');
  assert.equal(context.getDirectory('packages/README.md'), 'packages');
  assert.equal(context.getDirectory('go.mod'), '');
  assert.equal(context.getCategoryLabel('dir:'), 'Root files');
  assert.equal(context.getCategoryLabel('dir:packages/web'), 'packages/web/');
});

test('change types come from the file tree octicon', () => {
  const icon = (className) => ({getAttribute: () => className});
  assert.equal(context.getChangeStatus(icon('octicon octicon-file-added fgColor-success')), 'added');
  assert.equal(context.getChangeStatus(icon('octicon octicon-file-diff fgColor-muted')), 'modified');
  assert.equal(context.getChangeStatus(icon('octicon octicon-file-removed fgColor-danger')), 'removed');
  assert.equal(context.getChangeStatus(icon('octicon octicon-file-moved')), 'renamed');
  assert.equal(context.getChangeStatus(icon('octicon octicon-file')), '');
  assert.equal(context.getChangeStatus(null), '');
});

test('file types are OR-ed and narrowed by folders and change types', () => {
  const file = (path, status = 'modified', generated = false) => ({path, status, generated});
  const match = (info, keys) => context.matchesSelection(info, keys);
  assert.equal(match(file('pkg/a.go'), ['lang:go', 'lang:python']), true);
  assert.equal(match(file('pkg/a_test.go'), ['lang:go']), false);
  assert.equal(match(file('pkg/a_test.go'), ['lang:go', 'dir:pkg']), false);
  assert.equal(match(file('pkg/a_test.go'), ['lang-test:go', 'dir:pkg']), true);
  assert.equal(match(file('cmd/a_test.go'), ['lang-test:go', 'dir:pkg']), false);
  assert.equal(match(file('cmd/a.go', 'added'), ['dir:cmd', 'change:added']), true);
  assert.equal(match(file('cmd/a.go', 'modified'), ['all', 'change:added']), false);
  assert.equal(match(file('cmd/a.go', ''), ['change:added']), false);
  assert.equal(match(file('cmd/a.go', 'added', true), ['lang:go']), false);
  assert.equal(match(file('cmd/a.go'), []), false);
  assert.equal(match(file(''), ['all']), false);
});

test('All files replaces other file types but keeps folders and change types', () => {
  const toggle = (selected, key, checked) => Array.from(context.toggleCategory(selected, key, checked));
  assert.deepEqual(toggle(['lang:go', 'dir:pkg', 'change:added'], 'all', true), ['dir:pkg', 'change:added', 'all']);
  assert.deepEqual(toggle(['all', 'dir:pkg'], 'lang:go', true), ['dir:pkg', 'lang:go']);
  assert.deepEqual(toggle(['all'], 'dir:pkg', true), ['all', 'dir:pkg']);
  assert.deepEqual(toggle(['lang:go', 'dir:pkg'], 'lang:go', false), ['dir:pkg']);
  assert.equal(context.describeSelection([]), 'None');
  assert.equal(context.describeSelection(['lang-test:go', 'deps']), 'Go tests, Dependencies and lock files');
  assert.equal(context.describeSelection(['dir:pkg', 'change:added']), 'All types in pkg/ (Added)');
});

test('menu options follow the files in the PR and keep selected empty options', () => {
  const infos = [
    {path: 'pkg/a.go', status: 'added', generated: false},
    {path: 'pkg/b.go', status: 'modified', generated: false},
    {path: 'pkg/a_test.go', status: 'added', generated: false},
    {path: 'web/x.py', status: 'removed', generated: false},
    {path: 'go.sum', status: 'modified', generated: false},
  ];
  const options = context.getCategoryOptions(infos, ['lang:rust', 'dir:gone'], 6);
  const summary = options.map(({group, key, count}) => `${group} ${key} ${count}`);
  assert.deepEqual(Array.from(summary), [
    'type all 6',
    'type lang:go 2',
    'type lang-test:go 1',
    'type lang:python 1',
    'type lang:rust 0',
    'type generated 0',
    'type deps 1',
    'type test 1',
    'dir dir:gone 0',
    'dir dir:pkg 3',
    'dir dir:web 1',
    'dir dir: 1',
    'change change:added 2',
    'change change:modified 2',
    'change change:removed 1',
  ]);
});

test('saved settings drop unknown keys and keep valid dynamic ones', () => {
  for (const key of ['all', 'lang:go', 'lang-test:python', 'deps', 'config', 'dir:', 'dir:pkg', 'change:renamed']) {
    assert.equal(context.isValidCategory(key), true, key);
  }
  for (const key of ['go-test', 'frontend', 'lang:cobol', 'change:copied', 42]) {
    assert.equal(context.isValidCategory(key), false, String(key));
  }
});

test('GitHub generated notice is remembered after Load Diff removes it', () => {
  let showNotice = true;
  const file = {
    closest: () => file,
    matches: () => false,
    getAttribute: (name) => name === 'data-file-path' ? 'mock/generated.go' : null,
    querySelector: (selector) => selector === '[data-diff-anchor] .fgColor-muted' && showNotice
      ? {textContent: 'Some generated files are not rendered by default. Learn more about customizing how changed files appear on GitHub.'}
      : null,
  };
  assert.equal(context.isGeneratedFile(file), true);
  showNotice = false;
  assert.equal(context.isGeneratedFile(file), true);
  file.getAttribute = (name) => name === 'data-file-path' ? 'src/main.go' : null;
  assert.equal(context.isGeneratedFile(file), false);
});

test('file paths come from the diff container or its header', () => {
  const attributeNode = (attributes, child = null) => ({
    getAttribute: (name) => attributes[name] || null,
    querySelector: () => child,
  });
  for (const file of [
    attributeNode({'data-path': 'a.go'}),
    attributeNode({'data-file-path': 'a.go'}),
    attributeNode({}, attributeNode({'data-path': 'a.go'})),
    attributeNode({}, attributeNode({title: 'a.go'})),
  ]) {
    assert.equal(context.getFilePath({closest: () => file}), 'a.go');
  }
  assert.equal(context.getFilePath({closest: () => null}), '');
  assert.equal(context.getFilePath({closest: () => attributeNode({})}), '');
});

test('new React diff files expose paths only in the heading link, with direction marks', () => {
  const path = 'src/new_file_lifecycle_test.go';
  const file = {
    getAttribute: () => null,
    querySelector: (selector) => selector === 'h3 a[href^="#diff-"]'
      ? {textContent: `\u200e${path}\u200e`} : null,
  };
  const actual = context.getFilePath({closest: () => file});
  assert.equal(actual, path);
  assert.equal(context.matchesFileCategory(actual, 'lang-test:go'), true);
  assert.equal(context.matchesFileCategory(actual, 'lang:go'), false);
});

function bulkFixture(paths) {
  let now = 0;
  const visits = [];
  const files = new Map();
  const sandbox = vm.createContext({
    chrome: {runtime: {onMessage: {addListener() {}}, sendMessage() {}}},
    document: {readyState: 'loading', addEventListener() {}, querySelector: () => null,
      getElementById: (id) => files.get(id), querySelectorAll: () => []},
    location: {hostname: 'github.com', pathname: '/owner/repo/pull/1/changes', search: ''},
    Date: {now: () => now},
    window: {scrollY: 900, scrollTo: (x, y) => visits.push(y),
      setTimeout(callback, ms) { now += ms; queueMicrotask(callback); }},
  });
  vm.runInContext(fs.readFileSync(`${__dirname}/wide-github-toggle.js`, 'utf8'), sandbox);
  const entries = paths.map((path, i) => {
    const control = {checked: false, clicks: 0, click() { this.clicks++; this.checked = true; }};
    const element = {control, scrollIntoView: () => visits.push(path)};
    const entry = {path, id: `diff-${i}`, element};
    files.set(entry.id, element);
    return entry;
  });
  sandbox.getFileInventory = () => entries;
  sandbox.getActionTargets = (matcher, root) => [root.control];
  sandbox.isGeneratedFile = () => false;
  sandbox.scheduleSyncActionBar = () => {};
  return {sandbox, entries, files, visits, setTime: (value) => { now = value; }, getTime: () => now,
    run: () => sandbox.runBulkAction(sandbox.isViewedToggle, (control) => !control.checked, ['all'])};
}

test('bulk review visits files above the current scroll, verifies delayed state, and reports failures', async () => {
  const fixture = bulkFixture(['already.go', 'delayed.go', 'failed.go']);
  const [already, delayed, failed] = fixture.entries.map((entry) => entry.element.control);
  already.checked = true;
  let readyAt = Infinity;
  Object.defineProperty(delayed, 'checked', {get: () => fixture.getTime() >= readyAt});
  delayed.click = () => { delayed.clicks++; readyAt = fixture.getTime() + 500; };
  failed.click = () => { failed.clicks++; };
  const result = await fixture.run();
  assert.equal(result.status, 'Completed with errors');
  assert.deepEqual(Array.from(result.succeeded), ['delayed.go']);
  assert.deepEqual(Array.from(result.unchanged), ['already.go']);
  assert.equal(result.failed[0].path, 'failed.go');
  assert.equal(result.pending.length, 0);
  assert.equal(delayed.clicks, 1);
  assert.equal(failed.clicks, 1);
  assert.deepEqual(fixture.visits, ['already.go', 'delayed.go', 'failed.go', 900]);
});

test('changing PR or commit range stops before another click and does not scroll the new page', async () => {
  for (const part of ['pathname', 'search']) {
    const fixture = bulkFixture(['first.go', 'second.go']);
    fixture.entries[0].element.control.click = () => {
      fixture.sandbox.location[part] = part === 'pathname' ? '/owner/repo/pull/2/changes' : '?base=other';
    };
    const result = await fixture.run();
    assert.equal(result.status, 'Page changed');
    assert.equal(result.pending.length, 2);
    assert.equal(fixture.entries[1].element.control.clicks, 0);
    assert.deepEqual(fixture.visits, ['first.go']);
  }
});

test('manual stop and global timeout keep unconfirmed files in the unprocessed list', async () => {
  for (const status of ['Stopped', 'Timed out']) {
    const fixture = bulkFixture(['first.go', 'second.go']);
    fixture.entries[0].element.control.click = () => {
      if (status === 'Stopped') vm.runInContext("activeRun.status = 'Stopped'", fixture.sandbox);
      else fixture.setTime(120001);
    };
    const result = await fixture.run();
    assert.equal(result.status, status);
    assert.equal(result.pending.length, 2);
    assert.equal(result.succeeded.length, 0);
    assert.equal(fixture.entries[1].element.control.clicks, 0);
  }
});

test('unmounted files load through their tree links and unknown paths are reported separately', async () => {
  const fixture = bulkFixture(['lazy.go', '']);
  const entry = fixture.entries[0];
  const file = entry.element;
  fixture.files.delete(entry.id);
  delete entry.element;
  let navigations = 0;
  entry.link = {isConnected: true, click() { navigations++; fixture.files.set(entry.id, file); }};
  const result = await fixture.run();
  assert.equal(navigations, 1);
  assert.equal(file.control.clicks, 1);
  assert.equal(result.unknown.length, 1);
  assert.equal(result.succeeded.length, 1);
  assert.equal(result.status, 'Completed with errors');
});

test('storage read failures block bulk actions and a successful retry restores the saved choice', async () => {
  const fixture = bulkFixture(['main.go']);
  const {sandbox} = fixture;
  sandbox.chrome.storage = {local: {get(defaults, callback) {
    sandbox.chrome.runtime.lastError = {message: 'Storage unavailable'};
    callback(undefined);
    delete sandbox.chrome.runtime.lastError;
  }}};
  sandbox.loadReviewCategories();
  assert.equal(vm.runInContext('settingsError', sandbox), 'Storage unavailable');
  assert.equal(vm.runInContext('selectedCategories.length', sandbox), 0);
  assert.equal(await fixture.run(), undefined);
  assert.equal(fixture.entries[0].element.control.clicks, 0);
  sandbox.chrome.storage.local.get = (defaults, callback) => callback({wghReviewCategories: ['go-test', 'lang-test:go', 'dir:pkg']});
  sandbox.loadReviewCategories();
  assert.equal(vm.runInContext('settingsError', sandbox), '');
  assert.equal(vm.runInContext('selectedCategories.join(",")', sandbox), 'lang-test:go,dir:pkg');
});

test('bulk review visits only files matching the selected language and folder', async () => {
  const fixture = bulkFixture(['pkg/a.go', 'cmd/b.go', 'pkg/c.py', 'pkg/d_test.go']);
  const result = await fixture.sandbox.runBulkAction(fixture.sandbox.isViewedToggle,
    (control) => !control.checked, ['lang:go', 'dir:pkg']);
  assert.equal(result.status, 'Completed');
  assert.deepEqual(Array.from(result.succeeded), ['pkg/a.go']);
  assert.deepEqual(fixture.entries.map((entry) => entry.element.control.clicks), [1, 0, 0, 0]);
});

test('an incomplete file list is rejected before clicking any file', async () => {
  const fixture = bulkFixture(['first.go', 'second.go']);
  const getElement = fixture.sandbox.document.getElementById;
  fixture.sandbox.document.getElementById = (id) => id === 'prs-files-anchor-tab'
    ? {textContent: 'Files changed3 (3)'} : getElement(id);
  const result = await fixture.run();
  assert.equal(result.status, 'Failed');
  assert.match(result.failed[0].reason, /Only 2 of 3 files/);
  assert.equal(result.pending.length, 2);
  assert.equal(fixture.entries[0].element.control.clicks, 0);
});

test('stopping during directory expansion preserves the pending files', async () => {
  const fixture = bulkFixture(['first.go']);
  fixture.sandbox.document.querySelector = () => ({isConnected: true, getAttribute: () => 'false',
    firstElementChild: {click() { vm.runInContext("activeRun.status = 'Stopped'", fixture.sandbox); }}});
  const result = await fixture.run();
  assert.equal(result.status, 'Stopped');
  assert.equal(result.pending.length, 1);
  assert.equal(fixture.entries[0].element.control.clicks, 0);
});

function tabFixture(openTabs) {
  const listeners = {};
  const calls = [];
  const event = (name) => ({addListener: (callback) => { listeners[name] = callback; }});
  const sandbox = vm.createContext({
    URL,
    console,
    chrome: {
      tabs: {
        onCreated: event('created'), onRemoved: event('removed'), onUpdated: event('updated'),
        query: async (filter) => { calls.push(['query', filter.url.join(' ')]); return openTabs; },
        update: async (id, properties) => { calls.push(['update', id, JSON.stringify(properties)]); },
        remove: async (id) => { calls.push(['remove', id]); },
      },
      windows: {update: async (id, properties) => { calls.push(['focus', id, properties.focused]); }},
    },
  });
  vm.runInContext(fs.readFileSync(`${__dirname}/tab-dedupe.js`, 'utf8'), sandbox);
  const open = async (tab, ...urls) => {
    listeners.created(tab);
    for (const url of urls) {
      listeners.updated(tab.id, {url}, {...tab, url});
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  return {sandbox, listeners, calls, open};
}

test('GitHub page keys ignore trailing slashes, hashes and notification parameters', () => {
  const {sandbox} = tabFixture([]);
  const key = sandbox.getPageKey;
  assert.equal(key('https://github.com/qbox/las/issues/5748/'), 'https://github.com/qbox/las/issues/5748');
  assert.equal(key('https://github.com/qbox/las/issues/5748#issuecomment-1'), 'https://github.com/qbox/las/issues/5748');
  assert.equal(key('https://github.com/qbox/las/pull/1?notification_referrer_id=NT_x&w=1'),
    'https://github.com/qbox/las/pull/1?w=1');
  assert.notEqual(key('https://github.com/qbox/las/pull/1'), key('https://github.com/qbox/las/pull/1/changes'));
  assert.notEqual(key('https://github.com/qbox/las/issues?q=is%3Aopen'), key('https://github.com/qbox/las/issues'));
  assert.equal(key('https://gist.github.com/u/1'), 'https://gist.github.com/u/1');
  assert.equal(key('https://example.com/qbox/las'), null);
  assert.equal(key('chrome://newtab/'), null);
});

test('a new foreground tab for an open GitHub page switches to it, carries the hash and closes itself', async () => {
  const openTabs = [
    {id: 1, windowId: 9, url: 'https://github.com/qbox/las/issues/5748', lastAccessed: 5},
    {id: 2, windowId: 7, url: 'https://github.com/qbox/las/issues/5748', lastAccessed: 9},
    {id: 3, windowId: 7, url: 'https://github.com/qbox/las/issues/5748', lastAccessed: 1, incognito: true},
  ];
  const fixture = tabFixture(openTabs);
  const newTab = {id: 10, windowId: 7, active: true};
  openTabs.push({...newTab, url: 'https://github.com/qbox/las/issues/5748#issuecomment-1'});
  await fixture.open(newTab, 'chrome://newtab/', 'https://github.com/qbox/las/issues/5748#issuecomment-1');
  assert.deepEqual(fixture.calls.slice(1), [
    ['update', 2, JSON.stringify({url: 'https://github.com/qbox/las/issues/5748#issuecomment-1', active: true})],
    ['focus', 7, true],
    ['remove', 10],
  ]);
});

test('a background duplicate closes without stealing focus', async () => {
  const fixture = tabFixture([{id: 1, windowId: 7, url: 'https://github.com/qbox/las/pull/1/'}]);
  await fixture.open({id: 10, windowId: 7, active: false}, 'https://github.com/qbox/las/pull/1');
  assert.deepEqual(fixture.calls.slice(1), [['remove', 10]]);
});

test('different pages, Duplicate Tab, later navigation and non-GitHub pages are left alone', async () => {
  const existing = {id: 1, windowId: 7, url: 'https://github.com/qbox/las/pull/1'};
  for (const [tab, urls] of [
    [{id: 10, windowId: 7, active: true}, ['https://github.com/qbox/las/pull/1/changes']],
    [{id: 11, windowId: 7, active: true, openerTabId: 1}, ['https://github.com/qbox/las/pull/1']],
    [{id: 12, windowId: 7, active: true}, ['https://example.com/', 'https://github.com/qbox/las/pull/1']],
  ]) {
    const fixture = tabFixture([existing]);
    await fixture.open(tab, ...urls);
    assert.deepEqual(fixture.calls.filter(([name]) => name !== 'query'), [], `tab ${tab.id}`);
  }
  const fixture = tabFixture([existing]);
  fixture.listeners.updated(20, {url: 'https://github.com/qbox/las/pull/1'}, {id: 20, active: true});
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(fixture.calls, []);
});
