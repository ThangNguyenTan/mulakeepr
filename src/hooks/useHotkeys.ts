import { useEffect } from "react";

interface UseHotkeysOptions {
  enabled: boolean;
  onEscape: () => void;
  onToggleCommandPalette: () => void;
  onNewEntry: () => void;
  onSumUpToday: () => void;
  onToggleHideBalance: () => void;
  onToggleTheme: () => void;
  onFocusSearch: () => void;
  onOpenShortcuts: () => void;
}

export function useHotkeys({
  enabled,
  onEscape,
  onToggleCommandPalette,
  onNewEntry,
  onSumUpToday,
  onToggleHideBalance,
  onToggleTheme,
  onFocusSearch,
  onOpenShortcuts,
}: UseHotkeysOptions): void {
  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onToggleCommandPalette();
        return;
      }

      if (e.key === "Escape") {
        onEscape();
        return;
      }

      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k === "n") {
        e.preventDefault();
        onNewEntry();
      } else if (k === "s") {
        e.preventDefault();
        onSumUpToday();
      } else if (k === "h") {
        onToggleHideBalance();
      } else if (k === "t") {
        onToggleTheme();
      } else if (e.key === "/") {
        e.preventDefault();
        onFocusSearch();
      } else if (e.key === "?") {
        e.preventDefault();
        onOpenShortcuts();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    enabled,
    onEscape,
    onToggleCommandPalette,
    onNewEntry,
    onSumUpToday,
    onToggleHideBalance,
    onToggleTheme,
    onFocusSearch,
    onOpenShortcuts,
  ]);
}
