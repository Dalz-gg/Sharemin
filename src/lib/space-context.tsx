import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { toMessage } from './errors';
import { fetchMembers, fetchSpace, memberDisplayName, type Space, type SpaceMember } from './spaces';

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
  /** user_id から表示名を引く（そのスペースでの名前を優先する） */
  memberName: (userId: string | null) => string;
  /** user_id から、そのスペースでのアイコン写真を引く（なければ null） */
  memberAvatarPath: (userId: string | null) => string | null;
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
      const member = members.find((m) => m.user_id === userId);
      return member ? memberDisplayName(member) : '元メンバー';
    },
    [members],
  );

  const memberAvatarPath = useCallback(
    (userId: string | null) => {
      if (!userId) return null;
      return members.find((m) => m.user_id === userId)?.avatar_path ?? null;
    },
    [members],
  );

  return (
    <SpaceContext.Provider
      value={{ spaceId, space, members, error, isLoading, reload, reloadMembers, memberName, memberAvatarPath }}>
      {children}
    </SpaceContext.Provider>
  );
}

export function useSpace(): SpaceState {
  const value = useContext(SpaceContext);
  if (!value) throw new Error('useSpace は SpaceProvider の中で使ってください');
  return value;
}

/** スペースの外でも使える部品用（中ならスペースの情報、外なら null） */
export function useSpaceOptional(): SpaceState | null {
  return useContext(SpaceContext);
}
