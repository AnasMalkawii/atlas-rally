import { useEffect, useState } from 'react';

import { Badge, Card, Divider, Input, SectionTitle } from '@/components/ui';
import { useSound } from '@/hooks/useSound';
import { useGameStore } from '@/store/gameStore';
import * as api from '@/services/gameService';
import { GameError } from '@/services/gameService';
import {
  LOBBY_LIMITS,
  ROUND_LIMITS,
  TIMER_LIMITS,
  TIMER_PRESETS,
} from '@/config/game';
import { validateMatchConfig } from '@/utils/validation';
import { cn } from '@/lib/cn';
import type { MatchConfig } from '@/types/game';

/**
 * Host-only match configuration.
 *
 * Every control writes straight through to the server, so all 24 clients see
 * the change immediately and there is no "apply" step to forget. Non-hosts see
 * the same panel rendered read-only, which keeps everyone informed about what
 * they are about to play rather than making settings a surprise.
 */
export function MatchSettings({ isHost }: { isHost: boolean }) {
  const room = useGameStore((s) => s.room);
  const roomId = useGameStore((s) => s.roomId);
  const teams = useGameStore((s) => s.teams);

  const [draft, setDraft] = useState<MatchConfig | null>(room?.config ?? null);
  const [error, setError] = useState<string | null>(null);

  // Track the server's copy, except while this host is mid-edit - otherwise a
  // realtime echo of our own write would fight the input the user is typing in.
  useEffect(() => {
    if (room?.config) setDraft(room.config);
  }, [room?.config]);

  if (!room || !draft) return null;

  async function commit(patch: Partial<MatchConfig>) {
    const next = { ...draft!, ...patch };
    setDraft(next);
    setError(null);

    const valid = validateMatchConfig(next);
    if (!valid.ok) {
      setError(valid.error);
      return;
    }

    try {
      await api.updateRoomConfig(roomId!, next);
    } catch (err) {
      setError(err instanceof GameError ? err.message : 'Could not save that setting.');
    }
  }

  async function setTeamCount(count: number) {
    setError(null);
    try {
      await api.setTeamCount(roomId!, count);
    } catch (err) {
      setError(err instanceof GameError ? err.message : 'Could not change the team count.');
    }
  }

  const totalRounds = draft.stageOneRounds + draft.stageTwoRounds;
  const approxMinutes = Math.round(
    (draft.stageOneRounds * (draft.stageOneGuessSeconds + draft.resultsSeconds) +
      draft.stageTwoRounds *
        (draft.stageTwoExploreSeconds +
          (draft.stageTwoTimerMode === 'combined' ? 3 : draft.stageTwoGuessSeconds) +
          draft.resultsSeconds) +
      draft.introSeconds * 2) /
      60,
  );

  return (
    <Card>
      <SectionTitle hint={`~${approxMinutes} min | ${totalRounds} rounds`}>
        Match settings
      </SectionTitle>

      {error ? (
        <p role="alert" className="mb-3 text-sm text-danger-400">
          {error}
        </p>
      ) : null}

      {!isHost ? (
        <p className="mb-4 text-xs text-slate-500">Only the host can change these.</p>
      ) : null}

      <fieldset disabled={!isHost} className="space-y-5 disabled:opacity-70">
        {/* --- Teams --------------------------------------------------------- */}
        <Setting label="Teams" hint={`${LOBBY_LIMITS.maxPlayersPerTeam} players each, max`}>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: LOBBY_LIMITS.maxTeams }, (_, i) => i + 1).map((count) => (
              <Chip
                key={count}
                active={teams.length === count}
                onClick={() => setTeamCount(count)}
                disabled={!isHost}
              >
                {count}
              </Chip>
            ))}
          </div>
        </Setting>

        <Divider />

        {/* --- Stage 1 ------------------------------------------------------- */}
        <div>
          <div className="mb-3 flex items-center gap-2">
            <Badge tone="accent">Stage 1</Badge>
            <span className="text-sm font-semibold text-slate-300">Flags</span>
          </div>

          <Setting label="Rounds">
            <NumberStepper
              value={draft.stageOneRounds}
              min={ROUND_LIMITS.minRoundsPerStage}
              max={ROUND_LIMITS.maxRoundsPerStage}
              onChange={(v) => commit({ stageOneRounds: v })}
              disabled={!isHost}
              label="Stage 1 rounds"
            />
          </Setting>

          <Setting label="Time per round" hint="seconds">
            <TimerPicker
              value={draft.stageOneGuessSeconds}
              onChange={(v) => commit({ stageOneGuessSeconds: v })}
              disabled={!isHost}
              label="Stage 1 time per round"
            />
          </Setting>
        </div>

        <Divider />

        {/* --- Stage 2 ------------------------------------------------------- */}
        <div>
          <div className="mb-3 flex items-center gap-2">
            <Badge tone="accent">Stage 2</Badge>
            <span className="text-sm font-semibold text-slate-300">Streets</span>
          </div>

          <Setting label="Rounds" hint="0 to skip this stage">
            <NumberStepper
              value={draft.stageTwoRounds}
              min={0}
              max={ROUND_LIMITS.maxRoundsPerStage}
              onChange={(v) => commit({ stageTwoRounds: v })}
              disabled={!isHost}
              label="Stage 2 rounds"
            />
          </Setting>

          {draft.stageTwoRounds > 0 ? (
            <>
              <Setting label="Timer style">
                <div className="flex gap-1.5">
                  <Chip
                    active={draft.stageTwoTimerMode === 'split'}
                    onClick={() => commit({ stageTwoTimerMode: 'split' })}
                    disabled={!isHost}
                  >
                    Explore, then guess
                  </Chip>
                  <Chip
                    active={draft.stageTwoTimerMode === 'combined'}
                    onClick={() => commit({ stageTwoTimerMode: 'combined' })}
                    disabled={!isHost}
                  >
                    One timer
                  </Chip>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {draft.stageTwoTimerMode === 'split'
                    ? 'Imagery disappears when exploring time runs out, then the map appears for a short guessing window.'
                    : 'The map stays available the whole time, with a brief grace period to lock in at the end.'}
                </p>
              </Setting>

              <Setting label="Exploring time" hint="seconds">
                <TimerPicker
                  value={draft.stageTwoExploreSeconds}
                  onChange={(v) => commit({ stageTwoExploreSeconds: v })}
                  disabled={!isHost}
                  min={TIMER_LIMITS.minExploreSeconds}
                  max={TIMER_LIMITS.maxExploreSeconds}
                  label="Stage 2 exploring time"
                />
              </Setting>

              {draft.stageTwoTimerMode === 'split' ? (
                <Setting label="Guessing time" hint="seconds">
                  <TimerPicker
                    value={draft.stageTwoGuessSeconds}
                    onChange={(v) => commit({ stageTwoGuessSeconds: v })}
                    disabled={!isHost}
                    label="Stage 2 guessing time"
                  />
                </Setting>
              ) : null}
            </>
          ) : null}
        </div>

        <Divider />

        {/* --- Pacing -------------------------------------------------------- */}
        <Setting label="Results screen" hint="seconds">
          <NumberStepper
            value={draft.resultsSeconds}
            min={TIMER_LIMITS.minResultsSeconds}
            max={TIMER_LIMITS.maxResultsSeconds}
            step={3}
            onChange={(v) => commit({ resultsSeconds: v })}
            disabled={!isHost}
            label="Results screen seconds"
          />
        </Setting>
      </fieldset>

      <Divider className="my-5" />

      {/* Outside the fieldset on purpose: sound is a per-device preference, so
          every player controls their own regardless of who is host. */}
      <SoundSettings />
    </Card>
  );
}

/** Per-device audio preferences. Stored locally, never synced to the room. */
function SoundSettings() {
  const { enabled, volume, toggle, setVolume, play } = useSound();

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <span className="text-sm font-medium text-slate-300">Sound effects</span>
          <p className="text-xs text-slate-500">Just for you - not the whole room</p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Sound effects"
          onClick={toggle}
          className={cn(
            'relative h-6 w-11 shrink-0 rounded-full transition-colors',
            enabled ? 'bg-beacon-400' : 'bg-white/12',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform',
              enabled ? 'translate-x-[22px]' : 'translate-x-0.5',
            )}
          />
        </button>
      </div>

      {enabled ? (
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500">Volume</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            aria-label="Sound effect volume"
            onChange={(e) => setVolume(Number(e.target.value) / 100)}
            // Preview on release rather than on every drag step, which would
            // machine-gun the click sound while sliding.
            onPointerUp={() => play('lock')}
            onKeyUp={() => play('lock')}
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/12 accent-beacon-400"
          />
          <span className="numeric w-8 text-right text-xs text-slate-400">
            {Math.round(volume * 100)}
          </span>
        </div>
      ) : null}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Building blocks
// -----------------------------------------------------------------------------

function Setting({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-4 last:mb-0">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-slate-300">{label}</span>
        {hint ? <span className="text-xs text-slate-500">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

function Chip({
  active,
  onClick,
  disabled,
  children,
}: {
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        'min-w-9 rounded-lg px-3 py-1.5 text-sm font-semibold transition-all',
        'disabled:pointer-events-none disabled:opacity-60',
        active
          ? 'bg-beacon-400 text-abyss-950 shadow-[0_0_16px_-4px_rgba(56,189,248,.8)]'
          : 'bg-white/6 text-slate-300 hover:bg-white/12',
      )}
    >
      {children}
    </button>
  );
}

function NumberStepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  disabled,
  label,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  label: string;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(clamp(value - step))}
        disabled={disabled || value <= min}
        aria-label={`Decrease ${label}`}
        className="grid size-9 place-items-center rounded-lg bg-white/6 text-lg text-slate-300 transition-colors hover:bg-white/12 disabled:opacity-40"
      >
        −
      </button>

      <span
        className="numeric w-10 text-center font-display text-lg font-bold text-white"
        aria-live="polite"
        aria-label={`${label}: ${value}`}
      >
        {value}
      </span>

      <button
        type="button"
        onClick={() => onChange(clamp(value + step))}
        disabled={disabled || value >= max}
        aria-label={`Increase ${label}`}
        className="grid size-9 place-items-center rounded-lg bg-white/6 text-lg text-slate-300 transition-colors hover:bg-white/12 disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

/** Presets for speed, plus a free-text field for anything in between. */
function TimerPicker({
  value,
  onChange,
  disabled,
  label,
  min = TIMER_LIMITS.minGuessSeconds,
  max = TIMER_LIMITS.maxGuessSeconds,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  label: string;
  min?: number;
  max?: number;
}) {
  const isPreset = (TIMER_PRESETS as readonly number[]).includes(value);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {TIMER_PRESETS.map((preset) => (
        <Chip
          key={preset}
          active={value === preset}
          onClick={() => onChange(preset)}
          disabled={disabled || preset < min || preset > max}
        >
          {preset}s
        </Chip>
      ))}

      <Input
        type="number"
        min={min}
        max={max}
        value={isPreset ? '' : value}
        placeholder="custom"
        aria-label={`${label}, custom value in seconds`}
        disabled={disabled}
        onChange={(e) => {
          const next = Number(e.target.value);
          if (Number.isFinite(next) && next >= min && next <= max) onChange(next);
        }}
        className="h-9 w-24 text-sm"
      />
    </div>
  );
}
