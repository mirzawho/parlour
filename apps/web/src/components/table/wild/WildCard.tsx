import type { CSSProperties } from 'react';
import { isVeilHandle } from '@parlour/engine';
import { wildpileFace, type WildpileFace } from '@parlour/game-wildpile';
import { formatNumber, useT, type Translator } from '@/lib/i18n';
import tableStyles from '@/styles/table.module.css';
import wildStyles from '@/styles/wild.module.css';

export type WildCardProps = {
  card?: string;
  faceDown?: boolean;
  compact?: boolean;
  disabled?: boolean;
  /** Visual de-emphasis, separate from whether the button accepts input. */
  muted?: boolean;
  rotation?: number;
  onClick?: () => void;
};

/** Wild deck skin over the shared card chassis (size/border/hover from table.module.css). */
export function WildCard({
  card,
  faceDown: askedFaceDown = false,
  compact = false,
  disabled = false,
  muted = disabled,
  rotation = 0,
  onClick,
}: WildCardProps) {
  const t = useT();
  /*
   * A veiled handle is a card this client cannot read yet — most visibly the
   * one flying out of the stock on a draw, which arrives before the peel that
   * opens it does. Its face has no colour, so the deck skin painted it as the
   * four-colour wild: every pickup flew to the hand looking like a colour
   * changer and then became the real card on landing. A card whose face is not
   * known is a card back, which is what it is at a real table too.
   */
  const faceDown = askedFaceDown || (card !== undefined && isVeilHandle(card));
  const face = !faceDown && card ? safeFace(card) : null;
  const className = [
    tableStyles.card,
    compact ? tableStyles.cardCompact : '',
    muted ? tableStyles.cardDisabled : '',
    faceDown ? wildStyles.back : wildStyles.face,
    face ? colorClass(face) : '',
  ]
    .filter(Boolean)
    .join(' ');
  const style = { '--card-rotation': `${rotation}deg` } as CSSProperties;
  const faceDownLabel = t('card.faceDown');
  const label = face ? faceLabel(face, t) : faceDownLabel;

  if (onClick) {
    return (
      <button
        type="button"
        className={className}
        style={style}
        onClick={onClick}
        disabled={disabled}
        aria-label={faceDown ? faceDownLabel : t('card.play', { card: label })}
      >
        <CardContents face={face} faceDown={faceDown} />
      </button>
    );
  }

  return (
    <span className={className} style={style} aria-label={label}>
      <CardContents face={face} faceDown={faceDown} />
    </span>
  );
}

function faceLabel(face: WildpileFace, t: Translator): string {
  const { kind, value } = face.meta;
  if (kind === 'veiled') return t('card.faceDown');
  if (kind === 'wild') return t('card.wild');
  if (kind === 'wild-draw-four') return t('card.wildDrawFour');
  if (kind === 'wild-swap') return t('card.wildSwap');
  if (kind === 'wild-shuffle') return t('card.wildShuffle');
  const color = face.color ? t(`color.${face.color}`) : '';
  const actions = {
    skip: 'card.skip',
    reverse: 'card.reverse',
    'draw-two': 'card.drawTwo',
    'discard-all': 'card.discardAll',
  } as const;
  const label = kind === 'number' ? value : t(actions[kind]);
  return t('card.label', {
    rank: color,
    suit: typeof label === 'number' ? formatNumber(label) : (label ?? ''),
  });
}

function safeFace(card: string): WildpileFace | null {
  try {
    return wildpileFace(card);
  } catch {
    return null;
  }
}

function colorClass(face: WildpileFace): string {
  if (!face.color) return wildStyles.wildFace ?? '';
  return (
    {
      red: wildStyles.red,
      yellow: wildStyles.yellow,
      green: wildStyles.green,
      blue: wildStyles.blue,
    }[face.color] ?? ''
  );
}

function CardContents({ face, faceDown }: { face: WildpileFace | null; faceDown: boolean }) {
  const t = useT();
  if (faceDown) {
    return (
      <span className={wildStyles.backInset}>
        <span>W</span>
      </span>
    );
  }
  if (!face) {
    return <span className={wildStyles.pip}>?</span>;
  }
  const short = face.short ?? '?';
  return (
    <>
      {face.color && <i className={wildStyles.pipPlate} aria-hidden="true" />}
      <span className={wildStyles.corner} aria-hidden="true">
        {short}
      </span>
      <span className={wildStyles.cornerB} aria-hidden="true">
        {short}
      </span>
      <span className={wildStyles.pip} aria-hidden="true">
        {face.meta.kind === 'wild' ? (
          <small>{t('card.wild')}</small>
        ) : face.meta.kind === 'discard-all' ? (
          <span className={wildStyles.dropAllMark}>
            <i />
            <i />
            <strong>همه</strong>
          </span>
        ) : (
          short
        )}
      </span>
    </>
  );
}
