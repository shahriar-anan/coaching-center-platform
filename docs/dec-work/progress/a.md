# Agent A progress (Part 4, course video)

## Step 1: player independent of re-renders (done)

- `web/src/components/lms/student/video-player.tsx`: `onProgress` kept in `onProgressRef`; `flush` depends only on `itemId`; `flushRef` keeps the latest `flush`; teardown effect runs on `[itemId, lost]` only (leaving the page or changing item), flushes, destroys the player and resets via `lost()`; `lost()` sets phase `idle` and state `-1` (start cover with Play); the 1-second interval calls `lost()` when the player is null while playing.
- Type-check (`npx tsc --noEmit -p .`) and eslint on the file: clean. Not run as tests.
- Note: the first draft called `lost()` from a mount/item effect and eslint `react-hooks/set-state-in-effect` rejected it; the reset now sits in the teardown cleanup.

## Step 2: stable callback in learn-page (done)

- `web/src/components/lms/student/learn-page.tsx` (`LearnBody`): `refreshRef` holds the latest `refresh` (updated in an effect); `onProgress = useCallback(() => void refreshRef.current(), [])` is passed to `Stage`. Hooks sit before any return.
- Type-check and eslint on both course files: clean.

## Step 3: teardown test (pending)

## Needs orchestrator

- none yet
