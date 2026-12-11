# 15 — Frontend unit tests fail wholesale under Node 26 (localStorage)

**What to build:** Make `npm run test:unit` (vitest + jsdom) pass on Node 26
without the caller having to set `NODE_OPTIONS`. Found while implementing
ticket 14 (2026-12-11).

**Blocked by:** None.

**Status:** done

## Problem

On Node 26 (`v26.13.0` locally), every test file that touches `localStorage`
fails before reaching its assertions:

```
TypeError: Cannot read properties of undefined (reading 'clear')
  __resetProfilesForTests()
```

Node now ships its own global Web Storage. Without `--localstorage-file`,
Node's `localStorage` global is `undefined`, and it shadows the `localStorage`
that vitest's jsdom environment would provide. Confirmed pre-existing: the
failure reproduces on `e04bcd0` with ticket 14's changes stashed.

`package.json` `engines.node` allows `>=24.12.0`, so Node 26 is in range.

Workaround that works today:

```
NODE_OPTIONS=--no-experimental-webstorage npx vitest run
```

## Acceptance criteria

- [x] `npm run test:unit` passes on Node 26 with no extra env vars.
- [ ] Still passes on Node 22 / 24, which may not know the flag. Check
      whether an unknown `--no-experimental-webstorage` breaks them.
- [x] The fix lives in the repo (vitest config or the `test:unit` script),
      not in each developer's shell.

## Options to evaluate

- Vitest config: pass the flag to the test workers (`execArgv` in the test
  config) so only test processes get it.
- `test:unit` script: set `NODE_OPTIONS`. Simpler, but the env var syntax is
  not cross-platform.
- `src/__tests__/setup.ts`: reassign `globalThis.localStorage` to jsdom's
  `window.localStorage`. No flag needed, but more of a hack.

## Comments

2026-12-11: fixed with `test.execArgv: ['--no-experimental-webstorage']` in
`vitest.config.ts` (test workers only). 35/35 pass on Node 26.13.0 with no env
vars. Node 22/24 not run locally: `--experimental-webstorage` exists since
22.4.0 (opt-in there), so the negated flag is accepted; confirm on a 22/24
machine to tick the second criterion.
