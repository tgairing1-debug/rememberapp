# Jest-Expo Test Setup Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Install jest-expo and configure jest for unit testing in the Expo SDK 56 React Native project.

**Architecture:** Sequential setup of jest testing infrastructure via npm dependencies and configuration files. No code changes required, only new test infrastructure.

**Tech Stack:** jest-expo, jest, @types/jest (dev dependencies); Expo SDK 56

---

## Task 1: Install jest-expo and dependencies

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`

- [ ] **Step 1: Install jest-expo, jest, and @types/jest as dev dependencies**

```bash
npx expo install jest-expo jest @types/jest --save-dev
```

Expected output: Package manager confirms jest-expo, jest, and @types/jest added to devDependencies.

- [ ] **Step 2: Verify installation in package.json**

Check that `package.json` now has these entries in `devDependencies`:
- `"jest-expo"`: (version)
- `"jest"`: (version)
- `"@types/jest"`: (version)

---

## Task 2: Create jest.config.js

**Files:**
- Create: `jest.config.js` (project root)

- [ ] **Step 1: Create jest configuration file**

Create file `jest.config.js` at project root with content:

```js
module.exports = {
  preset: 'jest-expo',
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg)',
  ],
};
```

---

## Task 3: Add test script to package.json

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Add test script**

In `package.json`, locate the `"scripts"` object and add:

```json
"test": "jest"
```

Full scripts section should look similar to:
```json
"scripts": {
  "start": "expo start",
  "android": "expo start --android",
  "ios": "expo start --ios",
  "web": "expo start --web",
  "test": "jest"
}
```

---

## Task 4: Create placeholder test file

**Files:**
- Create: `src/services/__tests__/syncTask.test.ts`

- [ ] **Step 1: Create test directory structure**

Create directory `src/services/__tests__/` (if it doesn't exist).

- [ ] **Step 2: Create placeholder test file**

Create file `src/services/__tests__/syncTask.test.ts` with content:

```ts
describe('syncTask helpers', () => {
  it('placeholder', () => expect(true).toBe(true));
});
```

---

## Task 5: Verify jest setup works

**Files:**
- No files modified

- [ ] **Step 1: Run tests**

```bash
npm test
```

Expected output:
```
PASS  src/services/__tests__/syncTask.test.ts
  syncTask helpers
    ✓ placeholder (X ms)

Test Suites: 1 passed, 1 total
Tests:       1 passed, 1 total
```

---

## Task 6: Commit all changes

**Files:**
- Committed: `jest.config.js`, `package.json`, `package-lock.json`, `src/services/__tests__/syncTask.test.ts`

- [ ] **Step 1: Stage and commit**

```bash
git add jest.config.js package.json package-lock.json src/services/__tests__/syncTask.test.ts
git commit -m "chore: add jest-expo test setup"
```

Expected: Commit succeeds with message showing files added.
