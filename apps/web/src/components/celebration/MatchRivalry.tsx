'use client';

import { AvatarBadge } from '@/components/AvatarBadge';
import { useT, type Translator } from '@/lib/i18n';
import { scoreline, type Rivalry, type RivalStanding, type Tally } from '@/lib/match/rivalry';
import styles from '@/styles/rivalry.module.css';

/**
 * The standings strip under the podium: how today is going against these exact
 * faces, plus the all-time ledger underneath. Presentation only — every number
 * comes from `deriveRivalry`, so it reads the same for any game on the shelf.
 *
 * The headline is ALWAYS today's record. It used to be today's record or the
 * all-time one depending on how many games the run was up to, which meant the
 * same panel answered two different questions on consecutive screens and
 * looked, from the sofa, like it had forgotten the evening.
 */
export function MatchRivalry({
  rivalry,
  youName,
  youAvatarId,
}: {
  rivalry: Rivalry;
  youName?: string;
  youAvatarId?: string;
}) {
  const t = useT();
  const name = youName ?? t('common.you');
  const heading =
    rivalry.todayGames > 1
      ? t('rivalry.todayGames', { count: rivalry.todayGames })
      : t('rivalry.today');

  return (
    <section
      className={styles.panel}
      aria-label={t('rivalry.standingsLabel')}
      data-testid="match-rivalry"
    >
      <p className={styles.overline}>{heading}</p>
      {rivalry.duel ? (
        <Duel standing={rivalry.standings[0]!} youName={name} youAvatarId={youAvatarId} />
      ) : (
        <ul
          className={styles.rows}
          style={{ ['--rivalry-count' as string]: rivalry.standings.length }}
        >
          {rivalry.standings.map((standing) => (
            <Row key={standing.key} standing={standing} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Duel({
  standing,
  youName,
  youAvatarId,
}: {
  standing: RivalStanding;
  youName: string;
  youAvatarId?: string;
}) {
  const t = useT();
  return (
    <>
      <p className={styles.verdict} data-testid="rivalry-verdict">
        {verdict(standing.today, standing.name, t)}
      </p>
      <div className={styles.duel}>
        <div className={styles.duelSide}>
          {youAvatarId && (
            <AvatarBadge avatarId={youAvatarId} size="var(--rivalry-duel-avatar-size, 44px)" />
          )}
          <span className={styles.duelName}>{youName}</span>
        </div>
        <span className={styles.duelScore} data-testid="rivalry-score">
          {scoreline(standing.today)}
        </span>
        <div className={styles.duelSide}>
          <AvatarBadge avatarId={standing.avatarId} size="var(--rivalry-duel-avatar-size, 44px)" />
          <span className={styles.duelName}>{standing.name}</span>
        </div>
      </div>
      <p className={styles.footnote} data-testid="rivalry-alltime">
        {t('rivalry.allTime', { record: allTimeLine(standing, t) })}
      </p>
    </>
  );
}

function Row({ standing }: { standing: RivalStanding }) {
  const t = useT();
  return (
    <li className={styles.row} data-testid={`rivalry-row-${standing.key}`}>
      <AvatarBadge avatarId={standing.avatarId} size="var(--rivalry-row-avatar-size, 34px)" />
      <span className={styles.rowName}>{standing.name}</span>
      <span className={styles.rowScore}>{scoreline(standing.today)}</span>
      <span className={styles.rowNote}>
        {t('rivalry.rowAllTime', { record: scoreline(standing.allTime) })}
      </span>
    </li>
  );
}

/** "You lead 3–2" reads better on the winner's screen than a bare scoreline. */
function verdict(tally: Tally, rivalName: string, t: Translator): string {
  if (tally.wins > tally.losses)
    return t('rivalry.lead', { wins: tally.wins, losses: tally.losses });
  if (tally.wins < tally.losses)
    return t('rivalry.trails', { name: rivalName, wins: tally.wins, losses: tally.losses });
  return t('rivalry.square', { wins: tally.wins, losses: tally.losses });
}

function allTimeLine(standing: RivalStanding, t: Translator): string {
  const { allTime } = standing;
  const matches = t.count('rivalry.matches', allTime.games);
  return t('rivalry.versus', {
    record: scoreline(allTime),
    name: standing.name,
    matches,
  });
}
