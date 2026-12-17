function setDisabledClass(obj) {
  if (obj.enableWideGithub) {
    document.body.classList.remove('wgh-disabled');
  } else {
    document.body.classList.add('wgh-disabled');
  }
}

chrome.runtime.onMessage.addListener((request, sender, callback) => {
  setDisabledClass(request);
});

chrome.runtime.sendMessage({reload: true}, setDisabledClass);

const WGH_PR_ACTION_BAR_ID = 'wgh-pr-action-bar';
const WGH_PR_FILE_PATH = /^\/[^\/]+\/[^\/]+\/pull\/\d+\/(?:files|changes)(?:\/.*)?$/;
const WGH_ACTIONABLE_SELECTOR = [
  'button',
  'input',
  'label',
  'a[role="button"]',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="checkbox"]',
].join(', ');
const WGH_BULK_ACTION_POLL_MS = 250;
const WGH_BULK_ACTION_MAX_DURATION_MS = 120000;
const WGH_FILE_ACTION_TIMEOUT_MS = 5000;
const WGH_FILE_SELECTOR = '.file.js-file, [data-testid="diff-file"], [role="region"][id^="diff-"]';
// [id, label, extensions]; language categories are created only for languages present in the PR.
const WGH_LANGUAGES = [
  ['go', 'Go', ['go']],
  ['rust', 'Rust', ['rs']],
  ['python', 'Python', ['py', 'pyi']],
  ['typescript', 'TypeScript', ['ts', 'tsx', 'mts', 'cts']],
  ['javascript', 'JavaScript', ['js', 'jsx', 'mjs', 'cjs']],
  ['vue', 'Vue', ['vue']],
  ['svelte', 'Svelte', ['svelte']],
  ['html', 'HTML', ['html', 'htm']],
  ['css', 'CSS', ['css', 'scss', 'sass', 'less']],
  ['java', 'Java', ['java']],
  ['kotlin', 'Kotlin', ['kt', 'kts']],
  ['scala', 'Scala', ['scala']],
  ['c', 'C', ['c', 'h']],
  ['cpp', 'C++', ['cc', 'cpp', 'cxx', 'hpp', 'hh', 'hxx']],
  ['csharp', 'C#', ['cs']],
  ['ruby', 'Ruby', ['rb']],
  ['php', 'PHP', ['php']],
  ['swift', 'Swift', ['swift']],
  ['objc', 'Objective-C', ['m', 'mm']],
  ['dart', 'Dart', ['dart']],
  ['lua', 'Lua', ['lua']],
  ['shell', 'Shell', ['sh', 'bash', 'zsh']],
  ['sql', 'SQL', ['sql']],
  ['protobuf', 'Protobuf', ['proto']],
  ['terraform', 'Terraform', ['tf', 'hcl']],
  ['elixir', 'Elixir', ['ex', 'exs']],
  ['zig', 'Zig', ['zig']],
  ['nix', 'Nix', ['nix']],
];
const WGH_LANGUAGE_LABELS = new Map(WGH_LANGUAGES.map(([id, label]) => [id, label]));
const WGH_LANGUAGE_BY_EXTENSION = new Map(WGH_LANGUAGES.flatMap(([id, , extensions]) =>
  extensions.map((extension) => [extension, id])));
// Type categories other than languages, in menu order.
const WGH_TYPE_CATEGORIES = [
  ['markdown', 'Markdown'],
  ['generated', 'Generated code'],
  ['deps', 'Dependencies and lock files'],
  ['config', 'Config and build'],
  ['test', 'All tests'],
  ['other', 'Other files'],
];
const WGH_CHANGE_TYPES = [
  ['added', 'Added'],
  ['modified', 'Modified'],
  ['removed', 'Removed'],
  ['renamed', 'Renamed'],
];
// Top-level folders whose children are separate packages, grouped one level deeper.
const WGH_MONOREPO_DIRS = new Set(['packages', 'apps', 'services', 'libs', 'modules', 'crates', 'plugins']);
const WGH_MARKDOWN_PATH = /\.(?:md|markdown|mdown|mkd|mdx)$/i;
const WGH_GENERATED_PATH = /(?:\.pb(?:\.gw)?\.go|(?:^|\/)zz_generated[^/]*\.go|[._]generated\.[^/.]+|\.min\.(?:js|css)|_pb2(?:_grpc)?\.pyi?|\.pb\.(?:cc|h))$/;
const WGH_DEPENDENCY_FILE = /^(?:go\.(?:mod|sum|work|work\.sum)|package(?:-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.(?:toml|lock)|requirements[^/]*\.txt|Pipfile(?:\.lock)?|poetry\.lock|uv\.lock|pyproject\.toml|Gemfile(?:\.lock)?|composer\.(?:json|lock)|pom\.xml|(?:build|settings)\.gradle(?:\.kts)?|gradle\.lockfile|Podfile(?:\.lock)?|Package\.(?:swift|resolved)|mix\.lock|flake\.lock)$/;
const WGH_DEPENDENCY_DIR = /(?:^|\/)(?:vendor|node_modules|third_party)\//;
const WGH_CONFIG_PATH = /(?:(?:^|\/)\.github\/.*|\.(?:ya?ml|json[c5]?|toml|ini|cfg|conf|env|properties|xml|mk)|(?:^|\/)(?:Dockerfile[^/]*|Containerfile|(?:GNU)?[Mm]akefile|Jenkinsfile|Procfile|Taskfile[^/]*|Vagrantfile|CODEOWNERS)|(?:^|\/)\.[^/]+)$/;
// shortcut: Infer tests from paths; add project-specific rules if naming differs.
const WGH_TEST_DIR = /(?:^|\/)(?:__tests__|tests?|testdata|fixtures|cypress|e2e)\//i;
const WGH_TEST_NAME = /(?:^|[._-])(?:test|tests|spec)(?:[._-]|$)/i;
const WGH_TEST_CLASS_NAME = /[a-z0-9](?:Tests?|Spec|IT)\.[a-z]+$/;

let syncScheduled = false;
let domObserver = null;
let selectedCategories = null;
let generatedPagePath = '';
const generatedFilePaths = new Set();
let settingsError = '';
let activeRun = null;
let lastRun = null;

function normalizeText(value) {
  return (value || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function isPullRequestFilesPage() {
  return location.hostname === 'github.com' && WGH_PR_FILE_PATH.test(location.pathname);
}

function isVisible(element) {
  return !!(element.offsetWidth || element.offsetHeight || element.getClientRects().length);
}

function getLabelText(element) {
  if (!element.id) {
    return '';
  }

  const label = document.querySelector(`label[for="${CSS.escape(element.id)}"]`);
  return label ? label.textContent : '';
}

function getAccessibleText(element) {
  const parts = [];

  [
    'aria-label',
    'title',
    'data-testid',
    'data-view-component',
    'name',
    'value',
  ].forEach((attribute) => {
    const value = element.getAttribute(attribute);
    if (value) {
      parts.push(value);
    }
  });

  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy) {
    labelledBy.split(/\s+/).forEach((id) => {
      const label = document.getElementById(id);
      if (label) {
        parts.push(label.textContent);
      }
    });
  }

  if (element.labels) {
    Array.from(element.labels).forEach((label) => parts.push(label.textContent));
  }

  if (element.tagName === 'INPUT') {
    parts.push(getLabelText(element));
  }

  const closestLabel = element.closest('label');
  if (closestLabel) {
    parts.push(closestLabel.textContent);
  }

  parts.push(element.textContent);

  return normalizeText(parts.join(' '));
}

function getTargetElement(element) {
  if (element.tagName === 'LABEL') {
    return element.control || element.querySelector('input, button, a, [role="button"], [role="tab"]') || element;
  }

  return element;
}

function isActive(element) {
  if (typeof element.checked === 'boolean') {
    return element.checked;
  }

  const stateAttributes = [
    element.getAttribute('aria-checked'),
    element.getAttribute('aria-pressed'),
    element.getAttribute('aria-selected'),
    element.getAttribute('aria-current'),
    element.getAttribute('data-selected'),
    element.getAttribute('data-active'),
    element.getAttribute('data-state'),
  ].map(normalizeText);

  return stateAttributes.some((value) => ['true', 'page', 'active', 'on', 'selected', 'checked'].includes(value));
}

function getActionTargets(matcher, root) {
  const elements = Array.from(root.querySelectorAll(WGH_ACTIONABLE_SELECTOR));
  const targets = [];
  const seen = new Set();

  elements.forEach((element) => {
    if (element.closest(`#${WGH_PR_ACTION_BAR_ID}`) || !isVisible(element) || element.disabled) {
      return;
    }

    const target = getTargetElement(element);
    if (!target || seen.has(target)) {
      return;
    }

    const text = getAccessibleText(element) || getAccessibleText(target);
    if (!matcher(target, text)) {
      return;
    }

    seen.add(target);
    targets.push(target);
  });

  return targets;
}

function getFileInventory() {
  const files = new Map();
  document.querySelectorAll(WGH_FILE_SELECTOR).forEach((element) => {
    const path = getFilePath(element);
    files.set(element.id || path || element, {path, id: element.id, element});
  });
  document.querySelectorAll('[role="treeitem"]:not([aria-expanded])').forEach((item) => {
    const link = item.querySelector('a[href^="#diff-"]');
    if (!link || !item.id) return;
    const id = link.getAttribute('href').slice(1);
    const existing = files.get(id);
    files.set(id, {...existing, path: existing?.path || item.id, id, link,
      status: getChangeStatus(item.querySelector('svg[class*="octicon-file-"]'))});
  });
  return Array.from(files.values());
}

// The file tree marks each file with an octicon: file-added, file-diff, file-removed or file-moved.
function getChangeStatus(icon) {
  const className = icon ? icon.getAttribute('class') || '' : '';
  if (/\bocticon-file-added\b/.test(className)) return 'added';
  if (/\bocticon-file-removed\b/.test(className)) return 'removed';
  if (/\bocticon-file-(?:moved|renamed)\b/.test(className)) return 'renamed';
  if (/\bocticon-file-(?:diff|modified)\b/.test(className)) return 'modified';
  return '';
}

function getEntryInfo(entry) {
  return {
    path: entry.path,
    status: entry.status || '',
    generated: entry.element ? isGeneratedFile(entry.element) : generatedFilePaths.has(entry.path),
  };
}

function getExpectedFileCount() {
  const count = document.getElementById('prs-files-anchor-tab')?.textContent.match(/Files changed\s*(\d+)/i);
  return count ? Number(count[1]) : null;
}

function getRunPage() {
  return location.pathname + location.search;
}

function checkRun(run) {
  if (getRunPage() !== run.page || !isPullRequestFilesPage()) run.status = 'Page changed';
  else if (run.status === 'Running' && Date.now() - run.startedAt >= WGH_BULK_ACTION_MAX_DURATION_MS) {
    run.status = 'Timed out';
  }
  return run.status === 'Running';
}

async function waitForRun(check, run) {
  const startedAt = Date.now();
  while (checkRun(run)) {
    if (check()) return true;
    if (Date.now() - startedAt >= WGH_FILE_ACTION_TIMEOUT_MS) return false;
    await new Promise((resolve) => window.setTimeout(resolve, WGH_BULK_ACTION_POLL_MS));
  }
  return false;
}

function findFile(entry) {
  return (entry.id && document.getElementById(entry.id)) ||
    Array.from(document.querySelectorAll(WGH_FILE_SELECTOR)).find((file) => getFilePath(file) === entry.path);
}

async function runBulkAction(matcher, shouldClick, categories = null) {
  if (activeRun || settingsError) return;
  const run = {page: getRunPage(), startedAt: Date.now(), status: 'Running',
    succeeded: [], unchanged: [], skipped: [], failed: [], pending: [], unknown: []};
  activeRun = run;
  const initialScrollY = window.scrollY;
  try {
    const refreshPending = () => {
      const inventory = getFileInventory();
      run.unknown = inventory.filter((entry) => !entry.path).map((entry) => entry.id || 'Unknown file');
      // GitHub marks generated files only after their diff loads, so an unloaded file stays
      // pending if it would match either way; it is checked again once loaded.
      run.pending = inventory.filter((entry) => {
        if (!entry.path) return false;
        if (!categories) return true;
        const info = getEntryInfo(entry);
        return matchesSelection(info, categories) ||
          (!entry.element && matchesSelection({...info, generated: true}, categories));
      });
      return inventory.length;
    };
    refreshPending();
    scheduleSyncActionBar();
    // Expand directories so single-file/virtualized views also contribute their file links.
    let directory;
    while (checkRun(run) && (directory = document.querySelector('[role="tree"] [role="treeitem"][aria-expanded="false"]'))) {
      (directory.firstElementChild || directory).click();
      if (!await waitForRun(() => !directory.isConnected || directory.getAttribute('aria-expanded') !== 'false', run)) {
        if (checkRun(run)) throw new Error('Could not expand the file tree');
        break;
      }
    }
    if (!checkRun(run)) return run;
    const fileCount = refreshPending();
    if (!fileCount) throw new Error('No files found on this page');
    const expected = getExpectedFileCount();
    if (expected !== null && fileCount < expected) {
      throw new Error(`Only ${fileCount} of ${expected} files are listed. Expand the file tree or clear GitHub file filters and retry.`);
    }
    scheduleSyncActionBar();
    while (run.pending.length && checkRun(run)) {
      const entry = run.pending[0];
      try {
        let file = findFile(entry);
        if (!file && entry.link?.isConnected) entry.link.click();
        if (!await waitForRun(() => (file = findFile(entry)), run)) {
          if (!checkRun(run)) break;
          throw new Error('File did not load');
        }
        file.scrollIntoView({block: 'start'});
        let controls = [];
        const getControls = () => {
          const current = findFile(entry);
          return current ? getActionTargets(matcher, current) : [];
        };
        if (matcher === isViewedToggle) {
          if (!await waitForRun(() => (controls = getControls()).length > 0, run)) {
            if (!checkRun(run)) break;
            throw new Error('Viewed control did not load');
          }
        } else {
          controls = getControls();
        }
        if (!checkRun(run)) break;
        file = findFile(entry);
        if (categories && !matchesSelection({path: entry.path, status: entry.status || '',
          generated: isGeneratedFile(file)}, categories)) {
          run.skipped.push(entry.path);
        } else if (!controls.length) {
          run.skipped.push(entry.path);
        } else if (!controls.some(shouldClick)) {
          run.unchanged.push(entry.path);
        } else {
          controls.filter(shouldClick).forEach((control) => control.click());
          let stablePasses = 0;
          const confirmed = await waitForRun(() => {
            const current = getControls();
            stablePasses = current.length && current.every((control) => !shouldClick(control)) ? stablePasses + 1 : 0;
            return stablePasses >= 2;
          }, run);
          if (!checkRun(run)) break;
          if (!confirmed) throw new Error('Control did not reach the requested state');
          run.succeeded.push(entry.path);
        }
      } catch (error) {
        if (!checkRun(run)) break;
        run.failed.push({path: entry.path, reason: error.message});
      }
      run.pending.shift();
      scheduleSyncActionBar();
    }
    if (checkRun(run)) run.status = run.failed.length || run.unknown.length ? 'Completed with errors' : 'Completed';
  } catch (error) {
    run.status = 'Failed';
    run.failed.push({path: 'File list', reason: error.message});
  } finally {
    if (getRunPage() === run.page) window.scrollTo(0, initialScrollY);
    run.pending = run.pending.map(({path}) => ({path}));
    activeRun = null;
    lastRun = run;
    scheduleSyncActionBar();
  }
  return run;
}

function isViewedToggle(element, text) {
  if (element.matches('.js-reviewed-checkbox')) {
    return true;
  }

  if (text.includes('viewed files') || text.includes('show viewed files')) {
    return false;
  }

  return /(?:^|\b)(?:mark file as viewed|mark as viewed|viewed)(?:\b|$)/.test(text);
}

function getFileContainer(element) {
  return element.closest('.file, [data-file-path], [data-testid="diff-file"], [role="region"][id^="diff-"]');
}

function getFilePath(element) {
  const file = getFileContainer(element);
  if (!file) {
    return '';
  }

  const pathElement = file.querySelector('[data-path], [data-file-path], .file-info a[title]');
  const headingLink = file.querySelector('h3 a[href^="#diff-"]');
  return file.getAttribute('data-path') || file.getAttribute('data-file-path') ||
    (pathElement && (pathElement.getAttribute('data-path') ||
      pathElement.getAttribute('data-file-path') || pathElement.getAttribute('title'))) ||
    (headingLink ? headingLink.textContent.replace(/[\u200e\u200f]/g, '').trim() : '');
}

function isGeneratedFile(element) {
  const file = getFileContainer(element);
  if (!file) {
    return false;
  }
  const path = getFilePath(element);
  const notice = file.querySelector('[data-diff-anchor] .fgColor-muted');
  if (file.matches('[data-generated="true"]') ||
    (notice && notice.textContent.includes('Some generated files are not rendered by default.'))) {
    // Keep GitHub's classification after Load Diff removes the notice.
    generatedFilePaths.add(path);
  }
  return !!path && generatedFilePaths.has(path);
}

const pathTypeKeys = new Map();

// Type categories a path belongs to, besides "all". Every file lands in exactly one of
// generated, markdown, deps, lang:<id>, lang-test:<id>, test (tests without a known language),
// config or other; language tests are also in "test".
function getTypeKeys(path, generated = false) {
  if (!path) return [];
  if (generated) return ['generated'];
  let keys = pathTypeKeys.get(path);
  if (keys) return keys;
  const name = path.split('/').pop();
  const extension = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const language = WGH_LANGUAGE_BY_EXTENSION.get(extension);
  const test = WGH_TEST_DIR.test(path) || WGH_TEST_NAME.test(name) || WGH_TEST_CLASS_NAME.test(name);
  if (WGH_GENERATED_PATH.test(path)) keys = ['generated'];
  else if (WGH_MARKDOWN_PATH.test(path)) keys = ['markdown'];
  else if (WGH_DEPENDENCY_DIR.test(path) || WGH_DEPENDENCY_FILE.test(name)) keys = ['deps'];
  else if (language) keys = test ? [`lang-test:${language}`, 'test'] : [`lang:${language}`];
  else if (test) keys = ['test'];
  else if (WGH_CONFIG_PATH.test(path)) keys = ['config'];
  else keys = ['other'];
  pathTypeKeys.set(path, keys);
  return keys;
}

function matchesFileCategory(path, category, generated = false) {
  if (category === 'all') {
    return true;
  }
  return getTypeKeys(path, generated).includes(category);
}

function getDirectory(path) {
  const parts = path.split('/');
  if (parts.length === 1) return '';
  if (WGH_MONOREPO_DIRS.has(parts[0]) && parts.length > 2) return parts.slice(0, 2).join('/');
  return parts[0];
}

function getCategoryGroup(key) {
  if (key.startsWith('dir:')) return 'dir';
  if (key.startsWith('change:')) return 'change';
  return 'type';
}

function isValidCategory(key) {
  if (typeof key !== 'string') return false;
  if (key === 'all' || WGH_TYPE_CATEGORIES.some(([category]) => category === key)) return true;
  const language = key.match(/^lang(?:-test)?:(.+)$/);
  if (language) return WGH_LANGUAGE_LABELS.has(language[1]);
  if (key.startsWith('dir:')) return true;
  if (key.startsWith('change:')) return WGH_CHANGE_TYPES.some(([status]) => `change:${status}` === key);
  return false;
}

function getCategoryLabel(key) {
  const language = key.match(/^lang(-test)?:(.+)$/);
  if (language) return `${WGH_LANGUAGE_LABELS.get(language[2])}${language[1] ? ' tests' : ''}`;
  if (key === 'all') return 'All files';
  if (key === 'dir:') return 'Root files';
  if (key.startsWith('dir:')) return `${key.slice(4)}/`;
  const known = [...WGH_TYPE_CATEGORIES, ...WGH_CHANGE_TYPES.map(([status, label]) => [`change:${status}`, label])]
    .find(([category]) => category === key);
  return known ? known[1] : key;
}

// Types are OR-ed. Folders and change types narrow the result when any is selected;
// with only folders or change types selected, every file type is included.
function matchesSelection(info, categories) {
  if (!info.path || !categories.length) return false;
  const types = categories.filter((key) => getCategoryGroup(key) === 'type');
  const dirs = categories.filter((key) => getCategoryGroup(key) === 'dir');
  const changes = categories.filter((key) => getCategoryGroup(key) === 'change');
  return (!types.length || types.some((key) => matchesFileCategory(info.path, key, info.generated))) &&
    (!dirs.length || dirs.includes(`dir:${getDirectory(info.path)}`)) &&
    (!changes.length || changes.includes(`change:${info.status}`));
}

// "All files" excludes other file types; folders and change types are kept alongside either.
function toggleCategory(selected, key, checked) {
  const rest = selected.filter((category) => category !== key);
  if (!checked) return rest;
  if (key === 'all') return [...rest.filter((category) => getCategoryGroup(category) !== 'type'), key];
  if (getCategoryGroup(key) === 'type') return [...rest.filter((category) => category !== 'all'), key];
  return [...rest, key];
}

function describeSelection(selected) {
  if (!selected.length) return 'None';
  const labels = (group) => selected.filter((key) => getCategoryGroup(key) === group).map(getCategoryLabel);
  const types = labels('type');
  const dirs = labels('dir');
  const changes = labels('change');
  return [
    types.length ? types.join(', ') : 'All types',
    dirs.length ? `in ${dirs.join(', ')}` : '',
    changes.length ? `(${changes.join(', ')})` : '',
  ].filter(Boolean).join(' ');
}

// Menu options for the current file list; empty options are hidden unless selected.
function getCategoryOptions(infos, selected, total) {
  const counts = new Map();
  const languageTotals = new Map();
  const bump = (key) => counts.set(key, (counts.get(key) || 0) + 1);
  infos.forEach((info) => {
    getTypeKeys(info.path, info.generated).forEach((key) => {
      bump(key);
      const language = key.match(/^lang(?:-test)?:(.+)$/);
      if (language) languageTotals.set(language[1], (languageTotals.get(language[1]) || 0) + 1);
    });
    bump(`dir:${getDirectory(info.path)}`);
    if (info.status) bump(`change:${info.status}`);
  });
  selected.forEach((key) => {
    const language = key.match(/^lang(?:-test)?:(.+)$/);
    if (language && !languageTotals.has(language[1])) languageTotals.set(language[1], 0);
  });
  const option = (group, key) => ({group, key, label: getCategoryLabel(key), count: counts.get(key) || 0});
  const shown = ({key, count}) => count > 0 || selected.includes(key);
  const languages = Array.from(languageTotals).sort((a, b) => b[1] - a[1] ||
    WGH_LANGUAGE_LABELS.get(a[0]).localeCompare(WGH_LANGUAGE_LABELS.get(b[0])));
  const types = [
    {...option('type', 'all'), count: total},
    ...languages.flatMap(([id]) => [option('type', `lang:${id}`), option('type', `lang-test:${id}`)]).filter(shown),
    // Generated stays visible: unloaded diffs are only known to be generated after loading.
    ...WGH_TYPE_CATEGORIES.map(([key]) => option('type', key)).filter((item) => item.key === 'generated' || shown(item)),
  ];
  const dirKeys = new Set([...counts.keys(), ...selected].filter((key) => key.startsWith('dir:')));
  const dirs = Array.from(dirKeys, (key) => option('dir', key))
    .sort((a, b) => (a.key === 'dir:') - (b.key === 'dir:') || a.key.localeCompare(b.key));
  const changes = WGH_CHANGE_TYPES.map(([status]) => option('change', `change:${status}`)).filter(shown);
  return [...types, ...dirs, ...changes];
}

function isSourceToggle(element, text) {
  if (element.matches('.js-source')) {
    return true;
  }

  return /(?:display the )?source diff|(?:^|\b)source(?:\b|$)/.test(text);
}

function isRichDiffToggle(element, text) {
  if (element.matches('.js-rendered')) {
    return true;
  }

  return /(?:display the )?(?:rich diff|rendered)|(?:^|\b)(?:rich diff|rendered)(?:\b|$)/.test(text);
}

function createActionButton(label, title, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'wgh-pr-action-button';
  button.textContent = label;
  button.title = title;
  button.dataset.wghAction = label;
  button.addEventListener('click', async () => {
    if (!activeRun && !settingsError) await action();
  });
  return button;
}

function createActionBar() {
  const bar = document.createElement('div');
  bar.id = WGH_PR_ACTION_BAR_ID;
  bar.className = 'wgh-pr-action-bar';
  const categories = document.createElement('details');
  categories.className = 'wgh-pr-categories';
  const summary = document.createElement('summary');
  summary.className = 'wgh-pr-action-button';
  const choices = document.createElement('fieldset');
  choices.className = 'wgh-pr-category-options';
  const legend = document.createElement('legend');
  legend.textContent = 'File categories';
  choices.append(legend);
  const saveStatus = document.createElement('span');
  saveStatus.setAttribute('role', 'status');
  const preview = document.createElement('span');
  preview.className = 'wgh-pr-preview';
  const progress = document.createElement('span');
  progress.className = 'wgh-pr-progress';
  progress.setAttribute('role', 'status');
  const resultDetails = document.createElement('details');
  resultDetails.className = 'wgh-pr-result-details';
  const resultSummary = document.createElement('summary');
  resultSummary.textContent = 'File details';
  const resultFiles = document.createElement('ul');
  resultDetails.append(resultSummary, resultFiles);
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'wgh-pr-action-button';
  retry.textContent = 'Retry settings';
  retry.addEventListener('click', loadReviewCategories);
  const stop = document.createElement('button');
  stop.type = 'button';
  stop.className = 'wgh-pr-action-button';
  stop.textContent = 'Stop';
  stop.addEventListener('click', () => {
    if (activeRun) activeRun.status = 'Stopped';
    scheduleSyncActionBar();
  });
  const categoryLabels = new Map();
  let previousOptions = '';
  let previousDetails = '';
  const groups = [['type', 'File types'], ['dir', 'Folders'], ['change', 'Change types']].map(([group, text]) => {
    const section = document.createElement('div');
    section.className = 'wgh-pr-category-group';
    section.dataset.group = group;
    const heading = document.createElement('div');
    heading.className = 'wgh-pr-category-heading';
    heading.textContent = text;
    const list = document.createElement('div');
    section.append(heading, list);
    choices.append(section);
    return [group, {section, list}];
  });
  const groupLists = new Map(groups);
  function createChoice(key) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = key;
    input.addEventListener('change', () => {
      selectedCategories = toggleCategory(selectedCategories, key, input.checked);
      updateChoices();
      chrome.storage.local.set({wghReviewCategories: selectedCategories}, () => {
        saveStatus.textContent = chrome.runtime.lastError ?
          `Could not save categories: ${chrome.runtime.lastError.message}` : '';
      });
    });
    const countLabel = document.createElement('span');
    categoryLabels.set(key, countLabel);
    label.append(input, countLabel);
    return label;
  }
  function updateChoices() {
    const inventory = getFileInventory();
    const infos = inventory.filter((entry) => entry.path).map(getEntryInfo);
    const unloaded = inventory.filter((entry) => !entry.element).length;
    const unknown = inventory.filter((entry) => !entry.path).length;
    const options = getCategoryOptions(infos, selectedCategories, inventory.length);
    const optionsKey = options.map(({key}) => key).join('\n');
    // Rebuild checkboxes only when the set of categories changes, not on every count update.
    if (optionsKey !== previousOptions) {
      categoryLabels.clear();
      groupLists.forEach(({section, list}, group) => {
        const items = options.filter((item) => item.group === group);
        list.replaceChildren(...items.map(({key}) => createChoice(key)));
        section.hidden = !items.length;
      });
      previousOptions = optionsKey;
    }
    options.forEach(({key, label, count}) => {
      const text = `${label} (${count})`;
      const node = categoryLabels.get(key);
      if (node.textContent !== text) node.textContent = text;
    });
    choices.querySelectorAll('input').forEach((input) => {
      input.checked = selectedCategories.includes(input.value);
      input.disabled = !!activeRun || !!settingsError;
    });
    const title = `Files: ${describeSelection(selectedCategories)}`;
    if (summary.textContent !== title) summary.textContent = title;
    summary.title = title;
    const matched = infos.filter((info) => matchesSelection(info, selectedCategories)).length;
    const expected = getExpectedFileCount() ?? inventory.length;
    const previewText = `Matches: ${matched}; listed ${inventory.length}/${expected} files; ${unloaded} unloaded; ${unknown} unknown paths`;
    if (preview.textContent !== previewText) preview.textContent = previewText;
    const errorText = settingsError ? `Could not load categories: ${settingsError}. Bulk actions are disabled.` : '';
    if (settingsError && saveStatus.textContent !== errorText) saveStatus.textContent = errorText;
    retry.hidden = !settingsError;
    retry.disabled = selectedCategories === null;
    stop.hidden = !activeRun;
    stop.disabled = !activeRun || activeRun.status !== 'Running';
    bar.querySelectorAll('[data-wgh-action]').forEach((button) => {
      const noSelection = ['Review', 'Unreview'].includes(button.dataset.wghAction) && !selectedCategories.length;
      button.disabled = !!activeRun || !!settingsError || noSelection;
      button.classList.toggle('is-busy', !!activeRun);
    });
    const run = activeRun || lastRun;
    const progressText = run ? `${run.status}: ${run.succeeded.length} succeeded, ${run.unchanged.length} already matched, ${run.skipped.length} skipped, ${run.failed.length} failed, ${run.pending.length} unprocessed, ${run.unknown.length} unknown paths` : '';
    if (progress.textContent !== progressText) progress.textContent = progressText;
    const details = run ? [
      ...run.failed.map((file) => `Failed: ${file.path} — ${file.reason}`),
      ...run.pending.map((file) => `Unprocessed: ${file.path}`),
      ...run.unknown.map((id) => `Unknown path: ${id}`),
    ] : [];
    const detailsKey = JSON.stringify(details);
    if (detailsKey !== previousDetails) {
      resultFiles.replaceChildren(...details.map((text) => {
        const item = document.createElement('li');
        item.textContent = text;
        return item;
      }));
      previousDetails = detailsKey;
    }
    resultDetails.hidden = !details.length;
  }
  categories.append(summary, choices);
  bar.append(
    categories,
    createActionButton('Review', 'Mark files in the selected categories as reviewed', () => {
      categories.open = false;
      if (!selectedCategories.length) return;
      return runBulkAction(isViewedToggle, (element) => !isActive(element), [...selectedCategories]);
    }),
    createActionButton('Unreview', 'Clear reviewed state for files in the selected categories', () => {
      categories.open = false;
      if (!selectedCategories.length) return;
      return runBulkAction(isViewedToggle, (element) => isActive(element), [...selectedCategories]);
    }),
    createActionButton('Show source', 'Switch every diff to the raw source/text diff view', () => {
      return runBulkAction(isSourceToggle, (element) => !isActive(element));
    }),
    createActionButton('Show rich diff', 'Switch every supported diff to GitHub rich/rendered view', () => {
      return runBulkAction(isRichDiffToggle, (element) => !isActive(element));
    }),
    saveStatus,
    retry,
    stop,
    preview,
    progress,
    resultDetails,
  );
  bar.addEventListener('wgh:update', updateChoices);
  updateChoices();
  return bar;
}

function hasMultipleControls(element) {
  return element.querySelectorAll('button, summary, details, file-filter, [role="button"], [role="toolbar"]').length > 1;
}

function findClosestHost(element) {
  if (!element) {
    return null;
  }

  let current = element;
  while (current && current !== document.body) {
    if (isVisible(current) && hasMultipleControls(current)) {
      return current;
    }
    current = current.parentElement;
  }

  return element.parentElement && isVisible(element.parentElement) ? element.parentElement : null;
}

function findVisibleMatch(selectors) {
  for (const selector of selectors) {
    const matches = document.querySelectorAll(selector);
    for (const match of matches) {
      if (isVisible(match)) {
        return match;
      }
    }
  }

  return null;
}

function findToolbarAnchorByText() {
  const toolbarAnchors = Array.from(document.querySelectorAll('button, summary, [role="button"], a[role="button"]'))
    .filter(isVisible);
  // Prefer the files toolbar: "Submit review" also sits in the sticky PR mini header,
  // whose overflow: hidden clips the category dropdown.
  return toolbarAnchors.find((anchor) => {
    const text = getAccessibleText(anchor);
    return text === 'all commits' || /\d+\s*\/\s*\d+\s+viewed/.test(text);
  }) || toolbarAnchors.find((anchor) => getAccessibleText(anchor).includes('submit review')) || null;
}

function findHostFromAnchors(anchors) {
  for (const anchor of anchors) {
    if (!anchor || !isVisible(anchor)) {
      continue;
    }

    const host = findClosestHost(anchor);
    if (host) {
      return host;
    }
  }

  return null;
}

function findActionBarHost() {
  const directHost = findVisibleMatch([
    'div[data-pjax="#repo-content-pjax-container"][data-turbo-frame="repo-content-turbo-frame"]',
    '.pr-toolbar .d-flex.flex-items-center.flex-wrap',
    '.gh-header-actions + div .d-flex.flex-items-center.flex-wrap',
  ]);
  if (directHost) {
    return directHost;
  }

  const selectorAnchors = Array.from(document.querySelectorAll([
    'file-filter',
    '.diffbar-range-menu',
    '.js-reset-filters',
    '[data-target="file-filter.summary"]',
    '[data-target="diff-file-filter.resetFilters"]',
  ].join(', ')));
  const anchoredHost = findHostFromAnchors(selectorAnchors);
  if (anchoredHost) {
    return anchoredHost;
  }

  const textAnchorHost = findHostFromAnchors([findToolbarAnchorByText()]);
  if (textAnchorHost) {
    return textAnchorHost;
  }

  return null;
}

function syncActionBar() {
  if (activeRun) checkRun(activeRun);
  const existingBar = document.getElementById(WGH_PR_ACTION_BAR_ID);

  if (!isPullRequestFilesPage()) {
    if (existingBar) {
      existingBar.remove();
    }
    return;
  }

  if (!document.body || selectedCategories === null) {
    return;
  }

  if (generatedPagePath !== location.pathname) {
    generatedFilePaths.clear();
    generatedPagePath = location.pathname;
  }
  document.querySelectorAll('.file, [role="region"][id^="diff-"]').forEach(isGeneratedFile);

  const host = findActionBarHost();
  if (!host) {
    return;
  }

  const bar = existingBar || createActionBar();
  if (bar.parentElement !== host) {
    host.appendChild(bar);
  }
  bar.dispatchEvent(new Event('wgh:update'));
}

function scheduleSyncActionBar() {
  if (syncScheduled) {
    return;
  }

  syncScheduled = true;
  window.requestAnimationFrame(() => {
    syncScheduled = false;
    syncActionBar();
  });
}

function loadReviewCategories() {
  chrome.storage.local.get({wghReviewCategories: ['all']}, (result) => {
    settingsError = chrome.runtime.lastError ? chrome.runtime.lastError.message : '';
    const saved = result && result.wghReviewCategories;
    selectedCategories = settingsError ? [] : Array.isArray(saved) ? saved.filter(isValidCategory) : ['all'];
    if (selectedCategories.includes('all')) selectedCategories = toggleCategory(selectedCategories, 'all', true);
    if (!settingsError) {
      const status = document.querySelector(`#${WGH_PR_ACTION_BAR_ID} [role="status"]`);
      if (status) status.textContent = '';
    }
    scheduleSyncActionBar();
  });
}

function initPullRequestActionBar() {
  if (domObserver) {
    return;
  }

  domObserver = new MutationObserver(scheduleSyncActionBar);
  domObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  ['DOMContentLoaded', 'pjax:end', 'turbo:load', 'turbo:render', 'popstate'].forEach((eventName) => {
    window.addEventListener(eventName, scheduleSyncActionBar, true);
  });

  loadReviewCategories();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPullRequestActionBar, {once: true});
} else {
  initPullRequestActionBar();
}
