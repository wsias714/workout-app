import { useEffect } from "react";

// Keep the screen on while `on`. The phone drops the lock whenever the app is hidden, so ask again on return.
// Not supported, low battery, refused: do nothing.
export function useWakeLock(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return;
    let lock = null, over = false;
    const ask = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (over || (lock && !lock.released)) await got.release();
        else lock = got;
      } catch { /* the screen may sleep; the timer runs off the clock */ }
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      lock?.release().catch(() => {});
    };
  }, [on]);
}
