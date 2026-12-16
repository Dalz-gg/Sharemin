import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { toMessage } from './errors';
import { fetchSpace, type Space } from './spaces';

type SpaceState = {
  spaceId: string;
  space: Space | null;
  error: string | null;
  isLoading: boolean;
  reload: () => Promise<void>;
};

const SpaceContext = createContext<SpaceState | null>(null);

/** 開いているスペースの情報を、その中の全画面で共有する */
export function SpaceProvider({ spaceId, children }: PropsWithChildren<{ spaceId: string }>) {
  const [space, setSpace] = useState<Space | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setError(null);
      setSpace(await fetchSpace(spaceId));
    } catch (e) {
      setError(toMessage(e));
    }
  }, [spaceId]);

  // スペースごとに作り直される（_layout.tsx で key を付けている）ので、最初の 1 回だけ読み込む
  useEffect(() => {
    fetchSpace(spaceId)
      .then(setSpace)
      .catch((e) => setError(toMessage(e)))
      .finally(() => setIsLoading(false));
  }, [spaceId]);

  return (
    <SpaceContext.Provider value={{ spaceId, space, error, isLoading, reload }}>
      {children}
    </SpaceContext.Provider>
  );
}

export function useSpace(): SpaceState {
  const value = useContext(SpaceContext);
  if (!value) throw new Error('useSpace は SpaceProvider の中で使ってください');
  return value;
}
