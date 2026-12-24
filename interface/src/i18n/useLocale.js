import { useSyncExternalStore } from "react";
import { locale, subscribe } from "./locale.js";

export function useLocale() {
  return useSyncExternalStore(subscribe, locale, locale);
}
