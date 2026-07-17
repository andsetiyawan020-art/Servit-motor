import { useStorage } from './useStorage';
import { storage, AppSettings } from '../lib/storage';

/** Reactive hook for AppSettings — re-renders when settings change. */
export function useSettings() {
  const settings = useStorage(storage.getSettings);

  const updateSettings = (partial: Partial<AppSettings>) => {
    storage.setSettings({ ...settings, ...partial });
  };

  return { settings, updateSettings };
}
