Wide GitHub
===========

This plugin changes all GitHub repository pages to be full width and dynamically sized. Gists are supported as of version 1.1.0.

This repository always contains the latest version, the Chrome and Firefox extension updates may be delayed by submission reviews.

Installing
----------

As a Chrome Extension:

The Chrome extension can be installed from the [Chrome Web Store](https://chrome.google.com/webstore/detail/wide-github/kaalofacklcidaampbokdplbklpeldpj)

As a Firefox Addon:

The Firefox addon can be installed from the [Mozilla Addons Website](https://addons.mozilla.org/firefox/addon/wide-github-chrome/)

As a Greasemonkey / UserScript:

This script can be installed into Greasemonkey or other user script plugins by going here: [wide-github.user.js](https://raw.githubusercontent.com/xthexder/wide-github/master/build/wide-github.user.js)

As a Stylus / UserCSS

This style can be installed into Stylus by going here: [wide-github.user.css](https://raw.githubusercontent.com/xthexder/wide-github/master/build/wide-github.user.css)

Pull request actions
--------------------

In the Chrome and Firefox extensions, open the Files menu on the pull request
Files changed action bar and check one or more categories before clicking Review
or Unreview. The menu has three groups, built from the files in the current pull
request; options with no files are hidden unless they are selected:

- File types: a file matches if it is in any selected type. All files clears the
  other file types; choosing a specific type clears All files.
- Folders: when any folder is selected, only files in a selected folder match.
- Change types (Added, Modified, Removed, Renamed, read from the file tree icons):
  when any is selected, only files with a selected change type match.

Selecting only folders or change types includes every file type in them. Selecting
nothing disables Review and Unreview. Your selection is saved in the extension's
local storage and restored across pull requests and browser restarts; a saved
language or folder that is absent from the current pull request stays selected
and is shown with a count of 0.

File types, checked in this order; each file belongs to the first that applies:

- Generated code: files GitHub identifies with its generated-file notice or
  `data-generated="true"` marker, and paths such as `*.pb.go`, `*.pb.gw.go`,
  `zz_generated*.go`, `*_generated.*`, `*.generated.*`, `*.min.js`, `*.min.css`,
  `*_pb2.py` and `*.pb.cc`. No diff needs to be loaded to mark them Viewed. The
  GitHub classification is remembered within the current PR page after Load Diff;
  files already rendered without either signal cannot be identified as generated.
  Generated code stays in the menu even with a count of 0, because GitHub's marker
  is only known once a diff loads.
- Markdown: `.md`, `.markdown`, `.mdown`, `.mkd`, and `.mdx`.
- Dependencies and lock files: manifests and lock files such as `go.mod`,
  `go.sum`, `package.json`, `pnpm-lock.yaml`, `Cargo.lock`, `requirements*.txt`,
  `pyproject.toml` and `pom.xml`, and anything under `vendor/`, `node_modules/` or
  `third_party/`.
- A language and its tests, for example Go and Go tests, Python and Python tests,
  by file extension. Supported: Go, Rust, Python, TypeScript, JavaScript, Vue,
  Svelte, HTML, CSS (including SCSS, Sass and Less), Java, Kotlin, Scala, C, C++,
  C#, Ruby, PHP, Swift, Objective-C, Dart, Lua, Shell, SQL, Protobuf, Terraform,
  Elixir, Zig and Nix.
- All tests: language tests, plus test files in no listed language such as
  `testdata/input.json`.
- Config and build: YAML, JSON, TOML, INI, XML and similar files, dotfiles,
  `.github/`, `Dockerfile*`, `Makefile`, `Jenkinsfile` and `*.mk`.
- Other files: everything else.
- All files: includes every file, including generated files.

Tests are identified by `test`, `tests`, or `spec` filename segments (including
Go's `_test.go`), class-style names such as `FooTest.java`, `FooTests.cs`,
`FooSpec.scala` and `FooIT.java`, or directories named `test`, `tests`,
`__tests__`, `testdata`, `fixtures`, `cypress`, or `e2e`. Tests defined inside a
regular source file stay in the language category; the extension does not
inspect code to classify tests.

Folders are top-level directories; under `packages/`, `apps/`, `services/`,
`libs/`, `modules/`, `crates/` and `plugins/` they go one level deeper, such as
`packages/web/`. Files at the repository root are grouped as Root files.

Counts and the preview of matches use every file listed in the file tree, including
diffs that have not loaded. The preview also shows counts of unloaded files and
unknown paths. Counts can change as files load. Review and
Unreview process files individually using the diff containers and file tree,
including files above the current scroll position. Collapsed tree directories
are expanded, and unloaded diffs are opened through their file links. If GitHub
reports more changed files than the extension can list, the operation stops
before clicking any file; clear GitHub's file filters or expand the file tree
and retry. Files with unknown paths are listed separately and are not clicked.

Each control is clicked once and checked for the requested UI state. A file has
5 seconds to load its control or confirm the change; failures are listed by path
and the operation continues with the remaining files. The entire operation has
a 120-second limit. Results distinguish completion, errors, timeout, manual stop,
and page changes, with counts of succeeded, already matched, skipped, failed,
unprocessed, and unknown files. File details lists failures and remaining paths.

Stop prevents further clicks and leaves completed changes in place; an in-flight
change is not undone and remains unprocessed until confirmed by a later run.
Changing the PR or commit-range URL also stops the operation. The original scroll
position is restored only when still on the same page. Show source and Show rich
diff use the same per-file processing and apply to all supported files.

If saved categories cannot be read, an error is shown and all bulk actions are
disabled. Retry settings reloads the saved selection without falling back to
All files.

Switching to open tabs
---------------------

In the Chrome and Firefox extensions, when a new tab opens a GitHub or Gist page
that is already open, the extension switches to the open tab and closes the new
one. This covers links opened in a new tab, addresses typed into a new tab, and
links opened from other applications; navigating inside an existing tab is left
alone.

- Pages are the same when their address matches apart from a trailing slash, the
  `#` fragment, and GitHub's notification and email tracking parameters. Other
  query parameters count, so `?w=1` or a different issue search is a different page.
- If the new link has a different fragment, such as a comment anchor, the open tab
  scrolls to it without reloading.
- A tab opened in the background closes without taking focus.
- Duplicate Tab still works: a copy opened from the matching tab is kept.
- Private windows are matched only with private windows.

This needs host access to `github.com` and `gist.github.com` to read tab addresses.

Development
-----------

Run `node --test wide-github-toggle.test.js` to check classification, per-file
processing, incomplete lists, cancellation, timeouts, storage-read recovery, and
switching to open tabs.

To generate the user.js for Greasemonkey, run `make js`.

The user.css can be built using `make css`.

Build both browser extensions with `make chrome-extension mozilla-extension`.

