"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { authMessage } from "@/features/auth/browser-auth";
import { channelName } from "./browser-api";
const subscribeOnline = (update: () => void) => {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
};
export function useLiveAttendance<T>(
  initial: T,
  load: (signal: AbortSignal) => Promise<T>,
) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const active = useRef<AbortController | null>(null);
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const refresh = useCallback(async () => {
    if (!navigator.onLine || document.visibilityState !== "visible")
      return false;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setRefreshing(true);
    try {
      const next = await load(controller.signal);
      if (!controller.signal.aborted) {
        setData(next);
        setError("");
        return true;
      }
    } catch (e) {
      if (!controller.signal.aborted) setError(authMessage(e));
    } finally {
      if (active.current === controller) setRefreshing(false);
    }
    return false;
  }, [load]);
  useEffect(() => {
    const onResume = () => {
      void refresh();
    };
    const timer = setInterval(onResume, 15000);
    window.addEventListener("focus", onResume);
    window.addEventListener("online", onResume);
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener(channelName, onResume);
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(channelName)
        : null;
    if (channel) channel.onmessage = onResume;
    return () => {
      clearInterval(timer);
      active.current?.abort();
      window.removeEventListener("focus", onResume);
      window.removeEventListener("online", onResume);
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener(channelName, onResume);
      channel?.close();
    };
  }, [refresh]);
  return { data, error, refreshing, refresh, online };
}

export function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}
