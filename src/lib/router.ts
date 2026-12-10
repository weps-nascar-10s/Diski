import { useEffect, useState } from 'react';

export function navigate(to: string): void {
  const clean = to.replace(/^#?\/?/, '');
  window.location.hash = `#/${clean}`;
}

export interface Route {
  segs: string[];
  path: string;
  params: URLSearchParams;
}

export function useRoute(): Route {
  const [hash, setHash] = useState(() => window.location.hash || '#/');
  useEffect(() => {
    const handler = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
  }, []);
  const raw = hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  return {
    segs: pathPart.split('/').filter(Boolean),
    path: pathPart,
    params: new URLSearchParams(queryPart ?? ''),
  };
}
