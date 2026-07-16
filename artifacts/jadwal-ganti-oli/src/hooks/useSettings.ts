import { useEffect, useState } from 'react';
import { storage } from '../lib/storage';

export function useSettings() {
  const [settings, setSettings] = useState(storage.getSettings());

  useEffect(() => {
    const handleUpdate = () => setSettings(storage.getSettings());
    window.addEventListener('storage-updated', handleUpdate);
    return () => window.removeEventListener('storage-updated', handleUpdate);
  }, []);

  const updateSettings = (updates: Partial<typeof settings>) => {
    const next = { ...settings, ...updates };
    storage.setSettings(next);
  };

  return { settings, updateSettings };
}
