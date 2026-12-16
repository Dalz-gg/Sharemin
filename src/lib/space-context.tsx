import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { toMessage } from './errors';
import { fetchMembers, fetchSpace, type Space, type SpaceMember } from './spaces';

type SpaceState = {
  spaceId: string;
  space: Space | null;
  members: SpaceMember[];
  error: string | null;
  isLoading: boolean;
  /** スペースの情報を読み直す */
  reload: () => Promise<void>;
  /** メンバーを読み直す */
  reloadMembers: () => Promise<void>;
  /** user_id から表示名を引く */
  memberName: (userId: string | null) => string;
};

const SpaceContext = createContext<SpaceState | null>(null);

/** 開いているスペースの情報とメンバーを、その中の全画面で共有する */
export function SpaceProvider({ spaceId, children }: PropsWithChildren<{ spaceId: string }>) {
  const [space, setSpace] = useState<Space | null>(null);
  const [members, setMembers] = useState<SpaceMember[]>([]);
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

  const reloadMembers = useCallback(async () => {
    try {
      setMembers(await fetchMembers(spaceId));
    } catch (e) {
      setError(toMessage(e));
    }
  }, [spaceId]);

  // スペースごとに作り直される（_layout.tsx で key を付けている）ので、最初の 1 回だけ読み込む
  useEffect(() => {
    Promise.all([fetchSpace(spaceId), fetchMembers(spaceId)])
      .then(([loadedSpace, loadedMembers]) => {
        setSpace(loadedSpace);
        setMembers(loadedMembers);
      })
      .catch((e) => setError(toMessage(e)))
      .finally(() => setIsLoading(false));
  }, [spaceId]);

  const memberName = useCallback(
    (userId: string | null) => {
      if (!userId) return '';
      return members.find((m) => m.user_id === userId)?.profile?.display_name || '元メンバー';
    },
    [members],
  );

  return (
    <SpaceContext.Provider
      value={{ spaceId, space, members, error, isLoading, reload, reloadMembers, memberName }}>
      {children}
    </SpaceContext.Provider>
  );
}

export function useSpace(): SpaceState {
  const value = useContext(SpaceContext);
  if (!value) throw new Error('useSpace は SpaceProvider の中で使ってください');
  return value;
}
