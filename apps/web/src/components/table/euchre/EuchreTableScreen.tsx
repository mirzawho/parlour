'use client';

import { useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { orderedHand, type FxEvent } from '@parlour/engine';
import { euchreCatalog, type EuchreSuit } from '@parlour/game-euchre';
import { AnimatePresence } from 'motion/react';
import { getAvatar } from '@/lib/avatars';
import { useT, type MessageKey } from '@/lib/i18n';
import { useLocalizedGame } from '@/lib/i18n/gameContent';
import { EUCHRE_SFX_PACK } from '@/lib/audio/sfx';
import { useMatchTension } from '@/lib/audio/tension';
import { EUCHRE_MATCH_PACE_MS } from '@/lib/euchre/modes';
import { useMusicMood } from '@/stores/audio';
import { ArrivalProvider, useAdmittedHand } from '@/lib/table/arrival-presentation';
import { type DealPresentation, useDealPresentation } from '@/lib/table/deal-presentation';
import { suitName as suitLabel, type EuchreTableView } from '@/lib/euchre/view';
import { useTableAudio } from '../fx-animation';
import { HandRail, HandRailCard } from '../HandRail';
import { PlayingCard } from '../PlayingCard';
import {
  dealStateAttr,
  OpponentFan,
  SeatNameplate,
  TableCardFlight,
  TableErrorScreen,
  TableFxLayer,
  TableLoadingScreen,
  TablePlayfield,
  TableScreenFrame,
  TableTitlePill,
  TableTurnPop,
  useGameTextSurface,
  useTableMenu,
} from '../shell';
import { AvatarBadge } from '@/components/AvatarBadge';
import { EUCHRE_SUIT_META, EuchreFxLayer } from './fx-layer';
import tableStyles from '@/styles/table.module.css';
import styles from '@/styles/euchre.module.css';

const { SUIT_GLYPH, SUIT_COLOR } = EUCHRE_SUIT_META;

function teamLabelKey(label: string): MessageKey {
  return label.startsWith('North') ? 'table.teamNorthSouth' : 'table.teamEastWest';
}

const SUIT_NAME_KEY: Record<EuchreSuit, MessageKey> = {
  S: 'solitaire.suit.spades',
  H: 'solitaire.suit.hearts',
  D: 'solitaire.suit.diamonds',
  C: 'solitaire.suit.clubs',
};

const TEAM_ACCENTS: [string, string] = ['#e29349', '#4ba1ba'];
const ALL_SUITS: readonly EuchreSuit[] = ['S', 'H', 'D', 'C'];

export type EuchreTableScreenProps = {
  view: EuchreTableView | null;
  fx: readonly FxEvent[];
  fxKey: string | number;
  busy?: boolean;
  error?: string | null;
  onOrderUp?: (alone: boolean) => void;
  onCallTrump?: (suit: EuchreSuit, alone: boolean) => void;
  onPass?: () => void;
  onDiscard?: (card: string) => void;
  onPlay?: (card: string) => void;
  /** Fired only after the player confirms quitting from the shared table menu. */
  onQuit?: () => void;
};

export function EuchreTableScreen(props: EuchreTableScreenProps) {
  const { view, error } = props;
  const t = useT();
  const game = useLocalizedGame('euchre');
  const rootRef = useRef<HTMLElement>(null);
  const menu = useTableMenu(props.onQuit);
  const [alonePending, setAlonePending] = useState(false);
  const clearAlone = () => setAlonePending(false);
  const deal = useDealPresentation(props.fx, props.fxKey);
  useTableAudio(props.fx, props.fxKey, EUCHRE_SFX_PACK.id);

  const tense = useMatchTension({
    expectedMs: EUCHRE_MATCH_PACE_MS,
    running: Boolean(view) && view?.activeSeat !== null,
  });
  useMusicMood(tense ? 'tense' : null);

  useGameTextSurface(() => ({
    game: 'euchre',
    status: error ? 'error' : view ? (deal.dealing ? 'dealing' : 'ready') : 'loading',
    error,
    localSeat: view?.localSeat ?? null,
    activeSeat: view?.activeSeat ?? null,
    stage: view?.stageLabel ?? null,
    decision: view?.decision ?? null,
    trump: view?.trump ?? null,
    scores: view?.scores ?? null,
    handNo: view?.handNo ?? null,
    tricksPlayed: view?.tricksPlayed ?? null,
    upcard: deal.dealing ? null : (view?.upcard ?? null),
    hand: view
      ? orderedHand(deal.visibleCards(view.hand, view.localSeat), euchreCatalog.handOrder, {
          trump: view.trump,
        })
      : [],
    legalCards: deal.dealing ? [] : (view?.legalCards ?? []),
  }));

  if (error) {
    return <TableErrorScreen headline={t('table.errorHeadline')} message={error} />;
  }

  if (!view) {
    return <TableLoadingScreen copy={t('setup.busy.cuttingDeal')} />;
  }

  const localBusy = (props.busy ?? false) || deal.dealing;
  const partner = view.players.find((player) => player.seat === (view.localSeat + 2) % 4);

  return (
    <ArrivalProvider fx={props.fx} fxKey={props.fxKey} localSeat={view.localSeat}>
      <TableScreenFrame
        rootRef={rootRef}
        dealState={dealStateAttr(deal)}
        menu={menu}
        hud={
          <section className={styles.hudCluster}>
            <TableTitlePill
              eyebrow={game.name}
              status={t.locale === 'en' ? view.stageLabel : t('table.inPlay')}
            />
            <TeamScores view={view} />
          </section>
        }
      >
        <TablePlayfield label={t('table.playfield', { game: game.name })} feltMark="E">
          {view.trump && (
            <div
              className={styles.trumpBadge}
              style={{ '--trump-color': SUIT_COLOR[view.trump] } as CSSProperties}
            >
              <i>{SUIT_GLYPH[view.trump]}</i> trump
            </div>
          )}
          {view.alone && (
            <p className={styles.partnerNote}>
              {view.caller === view.localSeat
                ? 'You are playing this hand alone'
                : partner && view.sittingOut === partner.seat
                  ? `${partner.name} is playing alone`
                  : 'A lone hand is running'}
            </p>
          )}
          {view.players.map((player) => (
            <Seat
              key={player.seat}
              player={player}
              active={view.activeSeat === player.seat}
              displayCount={deal.visibleCount(player.seat, player.handCount)}
            />
          ))}
          <CenterTable view={view} deal={deal} />
          <LocalHand
            view={view}
            busy={localBusy}
            burying={view.decision === 'dealer-discard'}
            onPlay={props.onPlay}
            onDiscard={props.onDiscard}
            deal={deal}
          />
          {/* Shared flights paint first; named Euchre moments stay readable above them. */}
          <SharedCueLayer
            fx={props.fx}
            fxKey={props.fxKey}
            localSeat={view.localSeat}
            rootRef={rootRef}
          />
          <EuchreFxLayer
            fx={props.fx}
            fxKey={props.fxKey}
            localSeat={view.localSeat}
            rootRef={rootRef}
          />
          {view.decision && !localBusy && (
            <BidRail
              view={view}
              alonePending={alonePending}
              onAloneToggle={() => setAlonePending((value) => !value)}
              onOrderUp={(alone) => {
                clearAlone();
                props.onOrderUp?.(alone);
              }}
              onCallTrump={(suit, alone) => {
                clearAlone();
                props.onCallTrump?.(suit, alone);
              }}
              onPass={() => {
                clearAlone();
                props.onPass?.();
              }}
            />
          )}
        </TablePlayfield>
      </TableScreenFrame>
    </ArrivalProvider>
  );
}

function TeamScores({ view }: { view: EuchreTableView }) {
  const t = useT();
  return (
    <section
      className={styles.teamScores}
      data-team-scores
      aria-label={t('table.teamScoresTo', { target: view.targetScore })}
    >
      <span className={styles.scoreTarget}>{t('table.firstTo', { target: view.targetScore })}</span>
      {view.teams.map((team) => (
        <span
          key={team.team}
          className={styles.teamChip}
          data-maker={team.isMaker || undefined}
          style={{ '--team-accent': TEAM_ACCENTS[team.team] } as CSSProperties}
          aria-label={t('table.teamScoreTricks', {
            team: t(teamLabelKey(team.label)),
            points: team.score,
            tricks: t.count('table.tricksTaken', team.tricks),
          })}
        >
          <strong>{team.score}</strong>
          <small aria-hidden="true">
            {t(teamLabelKey(team.label))} · {team.tricks} trick{team.tricks === 1 ? '' : 's'}
          </small>
        </span>
      ))}
    </section>
  );
}

function Seat({
  player,
  active,
  displayCount,
}: {
  player: EuchreTableView['players'][number];
  active: boolean;
  displayCount: number;
}) {
  const t = useT();
  const avatar = getAvatar(player.avatarId);
  const style = {
    '--seat-accent': avatar.accent,
    '--seat-shade': avatar.shade,
    '--team-accent': TEAM_ACCENTS[player.team],
  } as CSSProperties;

  return (
    <div
      data-seat={player.seat}
      className={`${tableStyles.seat} ${tableStyles[`seat${player.seat}`]} ${active ? tableStyles.seatActive : ''} ${
        player.isSittingOut ? styles.seatSittingOut : ''
      }`}
      style={style}
      data-team={player.team}
    >
      {!player.isLocal && (
        <OpponentFan
          count={displayCount}
          max={6}
          spread={22}
          renderCard={({ rotation }) => <PlayingCard faceDown compact rotation={rotation} />}
        />
      )}
      <AvatarBadge
        avatarId={player.avatarId}
        size="clamp(3.2rem, 5.6vw, 4.8rem)"
        className={tableStyles.avatar}
      />
      <SeatNameplate name={player.name} isBot={player.isBot} />
      {player.isDealer && <span className={styles.dealerChip}>{t('table.dealer')}</span>}
      {player.isSittingOut && <small className="sr-only">{t('table.sittingOut')}</small>}
    </div>
  );
}

function CenterTable({ view, deal }: { view: EuchreTableView; deal: DealPresentation }) {
  const t = useT();
  const showKitty = view.biddingRound === 1 && view.upcard !== null;
  return (
    <>
      <div className={styles.trickZone} data-zone="trick" aria-label={t('table.currentTrick')}>
        {view.trick.map((play) => (
          <span key={play.seat} className={styles.trickCard} data-seat={play.seat}>
            <PlayingCard card={play.card} />
          </span>
        ))}
      </div>
      {showKitty && (
        <>
          <div className={styles.kitty}>
            <span className={styles.kittyStack} aria-label={t('table.kitty')}>
              {[0, 1, 2].map((index) => (
                <PlayingCard key={index} faceDown compact />
              ))}
            </span>
            <span className={styles.kittyLabel}>{t('table.kitty')}</span>
          </div>
          <div className={styles.upcard}>
            {!deal.discardReady ? (
              <PlayingCard faceDown />
            ) : (
              <PlayingCard card={view.upcard ?? undefined} rotation={-4} />
            )}
            <span className={styles.upcardLabel}>{t('table.turnItUp')}</span>
          </div>
        </>
      )}
    </>
  );
}

function LocalHand({
  view,
  busy,
  burying,
  onPlay,
  onDiscard,
  deal,
}: {
  view: EuchreTableView;
  busy: boolean;
  burying: boolean;
  onPlay?: (card: string) => void;
  onDiscard?: (card: string) => void;
  deal: DealPresentation;
}) {
  const t = useT();
  const plannedHand = orderedHand(
    deal.visibleCards(view.hand, view.localSeat),
    euchreCatalog.handOrder,
    { trump: view.trump },
  );
  const visibleHand = useAdmittedHand(plannedHand);
  const interactive = !busy && (burying || view.decision === 'play');
  const showLegality = !busy && view.decision === 'play';
  return (
    <HandRail
      count={visibleHand.length}
      zone={`hand:${view.localSeat}`}
      label={t('table.yourHand')}
      dealState={dealStateAttr(deal)}
      fanPlan={plannedHand}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {visibleHand.map((card, index) => {
          const playable = burying || view.legalCards.includes(card);
          const disabled = !interactive || (!playable && view.decision === 'play');
          return (
            <HandRailCard
              key={card}
              cardId={card}
              index={index}
              count={visibleHand.length}
              playable={showLegality || burying ? playable : undefined}
            >
              <PlayingCard
                card={card}
                disabled={disabled}
                onClick={burying ? () => onDiscard?.(card) : () => onPlay?.(card)}
              />
            </HandRailCard>
          );
        })}
      </AnimatePresence>
    </HandRail>
  );
}

function BidRail({
  view,
  alonePending,
  onAloneToggle,
  onOrderUp,
  onCallTrump,
  onPass,
}: {
  view: EuchreTableView;
  alonePending: boolean;
  onAloneToggle: () => void;
  onOrderUp?: (alone: boolean) => void;
  onCallTrump?: (suit: EuchreSuit, alone: boolean) => void;
  onPass?: () => void;
}) {
  const t = useT();
  const allowAlone = view.rules.goingAlone;
  const suits = useMemo(
    () =>
      ALL_SUITS.filter(
        (suit) => view.turnedDown === null || suitLabel(suit) !== suitOf(view.turnedDown as string),
      ),
    [view.turnedDown],
  );

  if (view.decision === 'order-up') {
    return (
      <div className={styles.bidRail} role="group" aria-label={t('table.biddingDecision')}>
        <p className={styles.bidPrompt}>{t('table.euchreOrderPrompt')}</p>
        <button
          type="button"
          className={`btn-fat ${styles.bidAction}`}
          onClick={() => onOrderUp?.(false)}
        >
          {t('table.orderItUp')}
        </button>
        {allowAlone && (
          <button
            type="button"
            className={`${styles.aloneToggle} ${styles.bidAction}`}
            data-on={alonePending || undefined}
            onClick={onAloneToggle}
            aria-pressed={alonePending}
          >
            {t('table.goAlone')}
          </button>
        )}
        <button
          type="button"
          className={`btn-fat btn-fat--ghost ${styles.bidAction}`}
          onClick={onPass}
        >
          {t('table.pass')}
        </button>
      </div>
    );
  }

  if (view.decision === 'call-trump') {
    return (
      <div className={styles.bidRail} role="group" aria-label={t('table.nameTrump')}>
        <p className={styles.bidPrompt}>{t('table.nameTrumpPrompt')}</p>
        <div className={styles.suitRow}>
          {(view.callSuits.length > 0 ? uniqueSuits(view.callSuits) : suits).map((suit) => (
            <button
              key={suit}
              type="button"
              className={styles.suitPick}
              style={{ '--suit-color': SUIT_COLOR[suit] } as CSSProperties}
              aria-label={t('table.callSuitOption', { suit: t(SUIT_NAME_KEY[suit]) })}
              onClick={() => onCallTrump?.(suit, alonePending)}
            >
              {SUIT_GLYPH[suit]}
            </button>
          ))}
        </div>
        {allowAlone && (
          <button
            type="button"
            className={`${styles.aloneToggle} ${styles.bidAction}`}
            data-on={alonePending || undefined}
            onClick={onAloneToggle}
            aria-pressed={alonePending}
          >
            {t('table.goAlone')}
          </button>
        )}
        {!view.canPass && <p className={styles.bidPrompt}>{t('table.stickDealer')}</p>}
        {view.canPass && (
          <button
            type="button"
            className={`btn-fat btn-fat--ghost ${styles.bidAction}`}
            onClick={onPass}
          >
            {t('table.pass')}
          </button>
        )}
      </div>
    );
  }

  if (view.decision === 'dealer-discard') {
    return (
      <div className={styles.bidRail} role="status">
        <p className={styles.bidPrompt}>{t('table.buryCard')}</p>
      </div>
    );
  }

  return null;
}

function SharedCueLayer({
  fx,
  fxKey,
  localSeat,
  rootRef,
}: {
  fx: readonly FxEvent[];
  fxKey: string | number;
  localSeat: number;
  rootRef: RefObject<HTMLElement | null>;
}) {
  return (
    <TableFxLayer
      fx={fx}
      fxKey={fxKey}
      rootRef={rootRef}
      presentation="hidden"
      renderCue={(cue) => {
        if (cue.type === 'deal') {
          const faceDown = cue.to !== `hand:${localSeat}` && cue.to !== 'discard';
          return (
            <TableCardFlight cueId={cue.id}>
              <PlayingCard
                card={faceDown ? undefined : cue.card}
                faceDown={faceDown && cue.card !== ''}
              />
            </TableCardFlight>
          );
        }
        if (cue.type === 'flip') {
          return (
            <TableCardFlight cueId={cue.id}>
              <PlayingCard card={cue.card} />
            </TableCardFlight>
          );
        }
        if (cue.type === 'turn') {
          return <TableTurnPop cueId={cue.id} seat={cue.seat} />;
        }
        return null;
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function suitOf(card: string): string | null {
  const letter = card[0];
  switch (letter) {
    case 'S':
      return 'spades';
    case 'H':
      return 'hearts';
    case 'D':
      return 'diamonds';
    case 'C':
      return 'clubs';
    default:
      return null;
  }
}

function uniqueSuits(suits: readonly EuchreSuit[]): EuchreSuit[] {
  return [...new Set(suits)];
}
