'use client';

import { useT, type MessageKey } from '@/lib/i18n';
import { EMOTES, type Emote } from '@/lib/multiplayer';

const LABEL_KEYS: Record<Emote, MessageKey> = {
  hello: 'emote.hello',
  nice: 'emote.nice',
  oops: 'emote.oops',
  wow: 'emote.wow',
  hurry: 'emote.hurry',
  gg: 'emote.gg',
};

export function EmoteWheel({
  onEmote,
  disabled = false,
}: {
  onEmote: (emote: Emote) => void;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <div
      className="panel-soft grid grid-cols-2 gap-2 p-3 sm:grid-cols-3"
      aria-label={t('emote.quick')}
    >
      {EMOTES.map((emote) => (
        <button
          key={emote}
          className="pill-soft transition-transform hover:scale-105 active:scale-95"
          type="button"
          disabled={disabled}
          onClick={() => onEmote(emote)}
        >
          {t(LABEL_KEYS[emote])}
        </button>
      ))}
    </div>
  );
}
