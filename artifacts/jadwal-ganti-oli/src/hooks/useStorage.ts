import { useState, useEffect } from 'react';

export function useStorage<T>(getter: () => T) {
  const [data, setData] = useState<T>(getter());

  useEffect(() => {
    const handleUpdate = () => setData(getter());
    window.addEventListener('storage-updated', handleUpdate);
    window.addEventListener('storage', handleUpdate); // from other tabs
    return () => {
      window.removeEventListener('storage-updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [getter]);

  return data;
}
