'use client';

import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import type { MatchSnapshot } from '@/stores/matchFlow';
import { derivePodium } from '@/lib/match/podium';
import { getAudioManager } from '@/lib/audio/AudioManager';
import { PARLOUR_SFX } from '@/lib/audio/sfx';
import { interpolateParts, useT, type Translator } from '@/lib/i18n';
import { AvatarBadge } from '@/components/AvatarBadge';
import styles from '@/styles/podium.module.css';

const RANK_MEDALS = ['#ffd9a0', '#cfd8dc', '#e2a07c'] as const;

export function MatchPodium({
  snapshot,
  children,
}: {
  snapshot: MatchSnapshot;
  /** Rendered inside the stage under the plaques — standings, extra flourishes. */
  children?: ReactNode;
}) {
  const t = useT();
  const entries = useMemo(
    () => derivePodium(snapshot.result, snapshot.seats),
    [snapshot.result, snapshot.seats],
  );

  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const compactLandscape = window.matchMedia(
      '(orientation: landscape) and (max-height: 560px)',
    ).matches;

    const ctx = gsap.context(() => {
      const timeline = gsap.timeline({ defaults: { ease: 'back.out(1.7)' } });
      timeline.from(`.${styles.headline}`, { scale: 0.5, opacity: 0, duration: 0.3 });
      timeline.from(
        `.${styles.plaque}`,
        {
          y: compactLandscape ? 8 : 64,
          opacity: 0,
          duration: 0.42,
          stagger: compactLandscape ? 0.05 : 0.09,
        },
        '-=0.05',
      );
      timeline.from(`.${styles.statsRow}`, { opacity: 0, duration: 0.24 }, '-=0.1');
      timeline.fromTo(
        `.${styles.coin}`,
        { y: -40, x: (i: number) => ((i % 7) - 3) * 14, opacity: 0 },
        {
          y: () => gsap.utils.random(160, 320),
          rotation: () => gsap.utils.random(-220, 220),
          opacity: 1,
          duration: () => gsap.utils.random(0.9, 1.5),
          ease: 'power1.in',
          stagger: { from: 'random', each: 0.03 },
        },
        '-=0.15',
      );
      timeline.to(`.${styles.coin}`, { opacity: 0, duration: 0.4 }, '>0.6');
    }, stage);

    return () => ctx.revert();
  }, [entries.length]);

  const winner = entries.find((entry) => entry.isWinner) ?? null;
  const winnerName = winner?.seat === snapshot.localSeat ? t('common.you') : winner?.name;
  const localWon =
    snapshot.localSeat === null ? true : winner !== null && winner.seat === snapshot.localSeat;

  const audio = getAudioManager();
  useEffect(() => {
    const timer = window.setTimeout(() => {
      audio.play(localWon ? PARLOUR_SFX.matchWin : PARLOUR_SFX.matchLose);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [audio, localWon]);

  return (
    <div ref={stageRef} className={styles.stage} data-testid="match-podium">
      <header className={styles.headline}>
        <p className={styles.overline}>{snapshot.result.reason.replace(/-/g, ' ')}</p>
        <h1 className="font-display text-4xl font-extrabold tracking-tight text-hearth-50 sm:text-5xl">
          {winner
            ? interpolateParts(t('matchEnd.won'), {
                name: <span data-testid="winner-name">{winnerName}</span>,
              })
            : t('matchEnd.complete')}
        </h1>
        <p className={styles.modeLine}>{modeLine(snapshot, t)}</p>
      </header>

      <ol
        className={styles.plaqueRow}
        style={{ ['--podium-seat-count' as string]: entries.length }}
      >
        {entries.map((entry, index) => (
          <li
            key={entry.seat}
            className={styles.plaque}
            data-winner={entry.isWinner || undefined}
            style={{ ['--plaque-accent' as string]: entry.accent }}
            data-testid={`podium-${entry.rank}`}
          >
            {entry.isWinner && (
              <span className={styles.coinField} aria-hidden="true">
                {Array.from({ length: 16 }, (_, i) => (
                  <i key={i} className={styles.coin} style={{ left: `${(i % 8) * 12 + 4}%` }} />
                ))}
              </span>
            )}
            <span
              className={styles.medal}
              style={{ background: RANK_MEDALS[index] ?? 'rgba(175,218,228,0.35)' }}
            >
              {ordinal(entry.rank, t)}
            </span>
            <AvatarBadge
              avatarId={avatarOf(snapshot, entry.seat)}
              size="var(--podium-avatar-size, 56px)"
            />
            <span className={styles.plaqueName}>
              {entry.name}
              {entry.seat === snapshot.localSeat && ` ${t('podium.youSuffix')}`}
            </span>
            <dl className={styles.statsRow}>
              {snapshot.game === 'euchre' ? (
                <div>
                  <dt>{t('podium.teamScore')}</dt>
                  <dd>{teamScoreOf(snapshot, entry.seat)}</dd>
                </div>
              ) : snapshot.game === 'wild' ? (
                <div>
                  <dt>{t('podium.cardsLeft')}</dt>
                  <dd>{entry.cardsLeft ?? 0}</dd>
                </div>
              ) : snapshot.game === 'cribbage' ? (
                <>
                  <div>
                    <dt>{t('podium.gamesWon')}</dt>
                    <dd>{entry.gamesWon}</dd>
                  </div>
                  <div>
                    <dt>{t('podium.lastBoard')}</dt>
                    <dd>{entry.pegTotal}</dd>
                  </div>
                </>
              ) : (
                <>
                  {/*
                   * The score first, because it is the one figure that says who
                   * won and by how much. A Blitz room used to reach here with a
                   * single round's hand values in `detail` — no lives, no round
                   * wins — so every plaque showed two zeroes and nothing about
                   * the match, which is what "you can't tell what happened"
                   * looks like. Whichever number the format is played for is
                   * on the plaque now, and the others stay below it.
                   */}
                  {entry.livesLeft !== null && (
                    <div>
                      <dt>{t('podium.lives')}</dt>
                      <dd>{entry.livesLeft}</dd>
                    </div>
                  )}
                  {entry.roundWins !== null && (
                    <div>
                      <dt>{t('podium.roundsWon')}</dt>
                      <dd>{entry.roundWins}</dd>
                    </div>
                  )}
                  <div>
                    <dt>{t('stats.blitzes')}</dt>
                    <dd>{entry.blitzes}</dd>
                  </div>
                  <div>
                    <dt>{t('podium.knockWins')}</dt>
                    <dd>{entry.knockWins}</dd>
                  </div>
                </>
              )}
            </dl>
          </li>
        ))}
      </ol>

      {children}
    </div>
  );
}

function teamScoreOf(snapshot: MatchSnapshot, seat: number): number {
  const detail = snapshot.result.rankings.find((rank) => rank.seat === seat)?.detail;
  const score =
    detail && typeof detail === 'object' && 'score' in detail
      ? (detail as { score?: unknown }).score
      : undefined;
  return typeof score === 'number' ? score : 0;
}

function modeLine(snapshot: MatchSnapshot, t: Translator): string {
  if (snapshot.game === 'euchre') {
    switch (snapshot.mode) {
      case 'classic':
        return t('podium.mode.euchre');
      case 'quick-cut':
        return t('podium.mode.euchreQuickCut');
      case 'long-game':
        return t('podium.mode.euchreLongGame');
      case 'old-school':
        return t('podium.mode.euchreOldSchool');
      default:
        return t('podium.mode.euchreClassic');
    }
  }
  if (snapshot.game === 'wild') {
    return snapshot.mode === 'party' ? t('podium.mode.wildParty') : t('podium.mode.wildClassic');
  }
  if (snapshot.game === 'cribbage') {
    if (snapshot.mode === 'cutthroat') return t('podium.mode.cribbageCutthroat');
    if (snapshot.mode === 'match-play') return t('podium.mode.cribbageMatch');
    return t('podium.mode.cribbageClassic');
  }
  switch (snapshot.mode) {
    case 'classic':
      return t('podium.mode.classic');
    case 'fast':
      return t('podium.mode.fast');
    case 'timed':
      return t('podium.mode.timed');
    default:
      return t('podium.mode.house');
  }
}

function avatarOf(snapshot: MatchSnapshot, seat: number): string {
  return snapshot.seats.find((info) => info.seat === seat)?.avatarId ?? 'ember';
}

function ordinal(rank: number, t: Translator): string {
  switch (rank) {
    case 1:
      return t('podium.first');
    case 2:
      return t('podium.second');
    case 3:
      return t('podium.third');
    default:
      return t('podium.nth', { rank });
  }
}
