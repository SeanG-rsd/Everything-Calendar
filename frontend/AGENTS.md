# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

## Current: SDK 57 (upgraded 2026-09-04)

Upgraded 54 → 57 once the user's Expo Go app gained SDK 57 support. The rule that
forced the earlier downgrades still stands: **don't bump the SDK without first
confirming what the actual test device's Expo Go app supports** — that app can't be
upgraded on demand, and it, not npm's `latest`, is the real ceiling.

The upgrade was `npm install expo@^57.0.0` + `npx expo install --fix`, plus five things
that `--fix` does not do for you:

- `ios.deploymentTarget` in `app.json` had to go 16.0 → **16.4**; expo-build-properties
  hard-errors below that on SDK 57, and the error surfaces as a failed `expo config`
  part-way through `expo install --fix`, so re-run `--fix` after fixing it.
- `expo-router/unstable-native-tabs` moved `Label`/`Icon`/`VectorIcon` back to being
  sub-properties of the trigger (`NativeTabs.Trigger.Label`) rather than top-level named
  exports. This shape has now flipped twice — `src/app/(app)/(tabs)/_layout.tsx` aliases
  them once at module scope so the JSX survives the next flip.
- `plugins/withAppIntents.js` required `@expo/config-plugins` directly, which is no
  longer hoisted to the project's top-level `node_modules`. Local config plugins must
  require **`expo/config-plugins`** — the stable re-export — not the package itself.
- `@react-native/jest-preset` is now a required devDependency (pinned to `0.86.3`, matching
  react-native). It is jest-expo's peer dependency from react-native 0.85 onward; before
  that it lived inside `react-native` itself and adding it broke the preset. That
  inversion is why the SDK 54 notes said the opposite.
- `expo-status-bar` ships an `app.plugin.js` again at 57, so the SDK 54 crash (it was in
  `app.json`'s `plugins` array with no config plugin behind it) can't recur. It's still
  left out of `plugins` — nothing needs it there; the package is used as a plain
  component import.

Verified after the upgrade: `npx tsc --noEmit` clean under TypeScript 6, all 153 jest
tests pass, `npx expo config` resolves the full plugin chain, `npx expo-doctor` 21/21.
Not verified on a device or in a native build.

## History

- Briefly on SDK 57, downgraded to SDK 56 (2026-07-19) because `expo-modules-jsi@57.0.3`
  called `deleteProperty(runtime, name)` with a raw Swift `String` and wouldn't build.
  **Fixed upstream in 57.0.4+** — the call now goes through a `toJSIPropNameID` helper.
  The `weak let` declarations in the same package are not a bug but a Swift toolchain
  floor; they need a current Xcode, which `eas.json` already requests via `"image": "latest"`.
- Downgraded 56 → 54 (2026-07-22) because the user's Expo Go only supported SDK 54.
