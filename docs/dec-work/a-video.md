# Agent A: course video goes black (PLAN.md Part 4)

Worktree `F:\cc-wt\dec-a`, branch `dec/a-video`. Web only; no Maven. Read README.md section 3 first.

## Files you own

- `web/src/components/lms/student/video-player.tsx`
- `web/src/components/lms/student/learn-page.tsx` (only the `onProgress` line, step 2)
- `web/tests/dec-a/video-player-teardown.test.tsx` (new)
- `docs/dec-work/progress/a.md`

## The bug (read PLAN.md 4.1 for the whole story)

`learn-page.tsx` line ~147 passes `onProgress={() => void refresh()}`, a new function on every render. In `video-player.tsx`, `flush` is a `useCallback(..., [itemId, onProgress])`, and the teardown effect is `useEffect(() => () => { flush(); playerRef.current?.destroy(); playerRef.current = null; }, [flush])`. When the first progress report's answer refreshes the page (~15 s), `flush` changes, React runs the teardown and the YouTube player is destroyed while our state still says "playing".

## Step 1: make the player independent of re-renders (`video-player.tsx`)

1. Add `const onProgressRef = useRef(onProgress);` and an effect that keeps it current: `useEffect(() => { onProgressRef.current = onProgress; }, [onProgress]);`
2. Change `flush` to call `onProgressRef.current?.(result)` and to depend only on `[itemId]`.
3. Replace the teardown effect with one that runs only on unmount or when `itemId` changes. Keep a ref to the latest `flush` (`flushRef`), and write:
   ```tsx
   useEffect(() => {
     return () => {
       flushRef.current();
       playerRef.current?.destroy();
       playerRef.current = null;
     };
   }, [itemId]);
   ```
   (`flushRef` is set the same way as `onProgressRef`.) Keep the existing comment style: one short line saying why.
4. Safety net: add a function `lost()` that sets `phase` to `"idle"`, `state` to `-1` and `time` to the last known time, so the start cover with the Play button shows again. Call it in the 1-second interval when `playerRef.current` is null while `playing` is true (today it just `return`s), and when the item changes. Pressing Play then calls `start()` again, which builds a new player and resumes from the server's `resumeAt`.
5. Do not change anything else: the YouTube settings, the clear layer, the covers, the strip, the controls and the keyboard keys stay as they are.

Type-check and lint (`npx tsc --noEmit -p .`, `npx eslint src/components/lms/student/video-player.tsx`). Commit: "Course player: keep the YouTube player when the page re-renders (it went black after the first progress report)".

## Step 2: stable callback in `learn-page.tsx`

In `LearnBody`, wrap the progress callback: `const onProgress = useCallback(() => void refresh(), [refresh]);` and pass `onProgress={onProgress}`. `useLmsRefresh()` returns a new function each render, so make `useLmsRefresh`'s result stable **only if** you can do it inside `learn-page.tsx` (for example keep `refresh` in a ref). Do not edit `web/src/lib/api/lms/hooks.ts`. Step 1 already fixes the bug; this step only avoids needless work.

Type-check, lint, commit: "Course page: one progress callback for the player".

## Step 3: a test (written, not run)

`web/tests/dec-a/video-player-teardown.test.tsx`, in the style of the other tests under `web/tests/` (look at one that renders a component with mocked hooks, for example `web/tests/stu-lms/` or any course test). Mock `window.YT` with a fake `Player` whose `destroy` is a `vi.fn()`, mock `fetchPlay` and `reportProgress` from `@/lib/api/lms/hooks`, render `VideoPlayer`, press Play, then re-render with a **new** `onProgress` function and assert `destroy` was **not** called. Then unmount and assert it was called once.

Type-check, lint, commit: "Test: the course player survives a re-render".

## Done

Final report per README section 3 rule 13.
