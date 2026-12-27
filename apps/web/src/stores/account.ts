import { create } from 'zustand';
import { DEFAULT_AVATAR_ID } from '@/lib/avatars';
import { catRequired, type Account, type AccountFailure } from '@/lib/cat/account';
import { useProfileStore } from './profile';

type AccountState = {
  account: Account | null;
  error: AccountFailure | null;
};

// The current account is transient. Local profile data remains independent.
export const useAccountStore = create<AccountState>(() => ({ account: null, error: null }));

export function usePlayerIdentity() {
  const account = useAccountStore((s) => s.account);
  const name = useProfileStore((s) => s.name);
  const avatarId = useProfileStore((s) => s.avatarId);
  if (!catRequired) return { name, avatarId };
  // Preserve the existing multiplayer name limit without cutting a surrogate pair.
  let display = '';
  for (const character of account?.fullname ?? '') {
    if (display.length + character.length > 32) break;
    display += character;
  }
  return { name: display, avatarId: DEFAULT_AVATAR_ID };
}
