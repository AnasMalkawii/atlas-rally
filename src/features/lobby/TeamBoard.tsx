import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

import { Badge, Button, Card, SectionTitle } from '@/components/ui';
import { useGameStore, selectIsHost, selectLocalPlayer } from '@/store/gameStore';
import * as api from '@/services/gameService';
import { GameError } from '@/services/gameService';
import { LOBBY_LIMITS, PRESENCE } from '@/config/game';
import { cn } from '@/lib/cn';
import type { Player, Team } from '@/types/game';

/**
 * The team board: who is here, who is on which team, who is ready.
 *
 * Two interaction models coexist deliberately. Any player can tap a team to
 * join it themselves, which is how a lobby self-organises in ten seconds. The
 * host additionally gets per-player controls to move and remove people, for
 * when it does not.
 */
export function TeamBoard() {
  const state = useGameStore();
  const isHost = selectIsHost(state);
  const localPlayer = selectLocalPlayer(state);
  const [error, setError] = useState<string | null>(null);
  const [pendingTeam, setPendingTeam] = useState<string | null>(null);

  const unassigned = state.players.filter((p) => !p.teamId);

  async function run(action: () => Promise<unknown>, teamId?: string) {
    setError(null);
    if (teamId) setPendingTeam(teamId);
    try {
      await action();
    } catch (err) {
      setError(err instanceof GameError ? err.message : 'That did not work.');
      window.setTimeout(() => setError(null), 4000);
    } finally {
      setPendingTeam(null);
    }
  }

  return (
    <div>
      <SectionTitle
        hint={`${state.players.length}/${LOBBY_LIMITS.maxPlayersPerRoom} players`}
      >
        Teams
      </SectionTitle>

      <AnimatePresence>
        {error ? (
          <motion.p
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="alert"
            className="mb-3 rounded-lg border border-danger-400/30 bg-danger-400/10 px-3 py-2 text-sm text-danger-400"
          >
            {error}
          </motion.p>
        ) : null}
      </AnimatePresence>

      <div className="grid gap-3 sm:grid-cols-2">
        {state.teams.map((team) => (
          <TeamCard
            key={team.id}
            team={team}
            players={state.players.filter((p) => p.teamId === team.id)}
            isHost={isHost}
            hostPlayerId={state.room?.hostPlayerId ?? null}
            localPlayerId={state.localPlayerId}
            busy={pendingTeam === team.id}
            onJoin={() => run(() => api.joinTeam(team.id), team.id)}
            onLeave={() => run(() => api.leaveTeam(state.roomId!), team.id)}
            onKick={(playerId) => run(() => api.kickPlayer(playerId))}
            onMove={(playerId) => run(() => api.assignPlayerToTeam(playerId, team.id), team.id)}
          />
        ))}
      </div>

      {unassigned.length > 0 ? (
        <div className="mt-5">
          <SectionTitle hint="pick a team to play">Not on a team</SectionTitle>
          <Card padded={false} className="p-3">
            <ul className="flex flex-wrap gap-2">
              {unassigned.map((player) => (
                <li key={player.id}>
                  <PlayerChip
                    player={player}
                    isHost={player.id === state.room?.hostPlayerId}
                    isSelf={player.id === state.localPlayerId}
                    canKick={isHost && player.id !== state.localPlayerId}
                    onKick={() => run(() => api.kickPlayer(player.id))}
                  />
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ) : null}

      {localPlayer && !localPlayer.teamId ? (
        <p className="mt-3 text-center text-sm text-signal-300">
          Pick a team above to join the match.
        </p>
      ) : null}
    </div>
  );
}

interface TeamCardProps {
  team: Team;
  players: Player[];
  isHost: boolean;
  hostPlayerId: string | null;
  localPlayerId: string | null;
  busy: boolean;
  onJoin: () => void;
  onLeave: () => void;
  onKick: (playerId: string) => void;
  onMove: (playerId: string) => void;
}

function TeamCard({
  team,
  players,
  isHost,
  hostPlayerId,
  localPlayerId,
  busy,
  onJoin,
  onLeave,
  onKick,
}: TeamCardProps) {
  const isMember = players.some((p) => p.id === localPlayerId);
  const isFull = players.length >= LOBBY_LIMITS.maxPlayersPerTeam;
  const allReady = players.length > 0 && players.every((p) => p.isReady);

  return (
    <Card
      padded={false}
      className={cn(
        'overflow-hidden p-4 transition-all',
        isMember && 'ring-1 ring-inset',
      )}
      style={
        isMember
          ? ({ '--tw-ring-color': `${team.color}66` } as React.CSSProperties)
          : undefined
      }
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="size-3 shrink-0 rounded-full"
            style={{ backgroundColor: team.color, boxShadow: `0 0 12px ${team.color}80` }}
            aria-hidden="true"
          />
          <h3 className="truncate font-display text-base font-bold text-white">{team.name}</h3>
        </div>

        <span className="numeric shrink-0 text-xs text-slate-500">
          {players.length}/{LOBBY_LIMITS.maxPlayersPerTeam}
        </span>
      </div>

      <ul className="mb-3 min-h-[2.25rem] space-y-1.5">
        {players.length === 0 ? (
          <li className="text-sm text-slate-600">Empty</li>
        ) : (
          players.map((player) => (
            <li key={player.id}>
              <PlayerChip
                player={player}
                isHost={player.id === hostPlayerId}
                isSelf={player.id === localPlayerId}
                canKick={isHost && player.id !== localPlayerId}
                onKick={() => onKick(player.id)}
                full
              />
            </li>
          ))
        )}
      </ul>

      {isMember ? (
        <Button variant="ghost" size="sm" fullWidth onClick={onLeave} loading={busy}>
          Leave team
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          fullWidth
          onClick={onJoin}
          disabled={isFull}
          loading={busy}
        >
          {isFull ? 'Team full' : 'Join team'}
        </Button>
      )}

      {allReady ? (
        <p className="mt-2 text-center text-[11px] font-semibold tracking-wide text-success-400 uppercase">
          Ready
        </p>
      ) : null}
    </Card>
  );
}

function PlayerChip({
  player,
  isHost,
  isSelf,
  canKick,
  onKick,
  full,
}: {
  player: Player;
  isHost: boolean;
  isSelf: boolean;
  canKick: boolean;
  onKick: () => void;
  full?: boolean;
}) {
  // The server treats a player as gone after this long without a heartbeat;
  // showing it early lets the lobby explain a stalled player before the host
  // has to wonder.
  const stale =
    Date.now() - Date.parse(player.lastSeenAt) > PRESENCE.staleAfterSeconds * 1000;

  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-lg bg-white/5 px-2.5 py-1.5',
        full && 'w-full',
        stale && 'opacity-50',
      )}
    >
      <span
        className={cn(
          'size-1.5 shrink-0 rounded-full',
          player.isReady ? 'bg-success-400' : stale ? 'bg-slate-600' : 'bg-slate-500',
        )}
        aria-hidden="true"
      />

      <span className="min-w-0 flex-1 truncate text-sm text-slate-200">
        {player.name}
        {isSelf ? <span className="ml-1 text-xs text-slate-500">(you)</span> : null}
      </span>

      {isHost ? (
        <Badge tone="accent" className="px-1.5 py-0.5 text-[9px]">
          Host
        </Badge>
      ) : null}

      {stale ? <span className="text-[10px] text-slate-500">away</span> : null}

      {canKick ? (
        <button
          onClick={onKick}
          className="shrink-0 rounded px-1 text-xs text-slate-600 transition-colors hover:text-danger-400"
          aria-label={`Remove ${player.name} from the room`}
          title={`Remove ${player.name}`}
        >
          ✕
        </button>
      ) : null}
    </div>
  );
}
