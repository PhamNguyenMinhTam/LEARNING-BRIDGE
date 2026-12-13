import { MediaPreview } from "../media/MediaPreview";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Mimo, mimoState, sensoryAttributes } from "../sensory/Mimo";
import type {
  MatchingAttempt,
  MatchingLifecycle,
  MatchingPresentation,
  MatchingSession,
  SensorySettings,
} from "@mindora/shared";
import { errorMessage, statusOf } from "../../services/api-client";
import { StimulusRenderer } from "./StimulusRenderer";
import type { MatchingEvent, MatchingRun } from "./matching-runtime";
import "./match-studio.css";

interface Feedback {
  trial: MatchingPresentation;
  position: number;
  outcome: MatchingAttempt;
}

export function MatchStudio({
  title,
  run,
  preview = false,
  onEvent,
  sessionPath,
  appearance,
  startOnMount,
}: {
  title: string;
  run: MatchingRun;
  preview?: boolean;
  sessionPath?: string;
  appearance?: SensorySettings;
  startOnMount?: boolean;
  onEvent?: (event: MatchingEvent) => void;
}) {
  const [session, setSession] = useState<MatchingSession>();
  const [mimoEvent, setMimoEvent] = useState<MatchingEvent>();
  const settings = preview
    ? appearance
    : (session?.sensory.appearance ?? appearance);
  const volume = settings
    ? settings.instructionAudio
      ? settings.audioVolume / 100
      : 0
    : (session?.sensory.instructionVolume ?? 0);
  function emit(event: MatchingEvent) {
    setMimoEvent(event);
    onEvent?.(event);
  }
  const mediaScope =
    session && sessionPath ? sessionPath + "/" + session.id : undefined;
  const [feedback, setFeedback] = useState<Feedback>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [canRetry, setCanRetry] = useState(false);
  const inFlight = useRef(false);
  const retry = useRef<(() => Promise<void>) | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const attachAudio = useCallback((element: HTMLAudioElement | null) => {
    audio.current = element;
    return () => {
      if (element && !element.paused) element.pause();
      audio.current = null;
    };
  }, []);

  useEffect(() => {
    if (audio.current) audio.current.volume = volume;
  }, [volume]);

  function focusInstruction() {
    requestAnimationFrame(() => heading.current?.focus());
  }

  async function perform(operation: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    if (audio.current && !audio.current.paused) audio.current.pause();
    retry.current = operation;
    setBusy(true);
    setError("");
    try {
      await operation();
      retry.current = undefined;
      setCanRetry(false);
    } catch (cause) {
      const status = statusOf(cause);
      const retryable = status === undefined || status >= 500;
      setCanRetry(retryable);
      if (!retryable) retry.current = undefined;
      setError(errorMessage(cause));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function start(focus = true) {
    const key = crypto.randomUUID();
    void perform(async () => {
      const next = await run.start(key);
      setSession(next);
      setFeedback(undefined);
      emit("lesson-started");
      if (next.trial && next.status === "IN_PROGRESS")
        emit("instruction-presented");
      if (next.status === "PAUSED") emit("lesson-paused");
      if (focus) focusInstruction();
    });
  }

  const autoStart = useEffectEvent(() => start(false));
  useEffect(() => {
    if (startOnMount) autoStart();
    // Effect events read the current props without restarting the preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startOnMount]);

  function control(action: MatchingLifecycle) {
    if (!session) return;
    void perform(async () => {
      const next = await run.control(session, action);
      setSession(next);
      if (action === "pause") emit("lesson-paused");
      if (action === "resume") emit("lesson-resumed");
      if (action === "complete") emit("lesson-completed");
      if (action === "resume" && feedback) emit("answer-evaluated");
      if (action === "end") setMimoEvent(undefined);
      if (action === "complete" || action === "end") {
        setFeedback(undefined);
      }
      focusInstruction();
    });
  }

  function interact(trial: MatchingPresentation, optionId?: string) {
    if (!session || session.status !== "IN_PROGRESS" || feedback) return;
    const key = crypto.randomUUID();
    void perform(async () => {
      const { outcome, session: next } = await run.trial(
        session,
        optionId
          ? {
              key,
              kind: "answer",
              trialId: trial.id,
              optionId,
              priorAttempts: session.attempt.attempts,
            }
          : { key, kind: "hint", trialId: trial.id },
      );
      setSession(next);
      if (optionId) {
        setFeedback({ trial, position: session.position, outcome });
        emit("answer-evaluated");
      } else {
        emit("hint-requested");
      }
    });
  }

  const locked = busy || canRetry;
  const trial = feedback?.trial ?? session?.trial;
  const attempt = feedback?.outcome ?? session?.attempt;
  const paused = session?.status === "PAUSED";
  const completed = session?.status === "COMPLETED";
  const ended =
    session?.status === "TERMINATED" || session?.status === "ABANDONED";
  const waiting = Boolean(session && trial && !paused && !completed && !ended);
  const continueLabel = feedback?.outcome.finalized
    ? session?.trial
      ? "Next trial"
      : "Finish activity"
    : "Try again";
  const feedbackText = feedback
    ? session?.support.feedback === "NEUTRAL"
      ? "Answer received."
      : feedback.outcome.correct
        ? "You found it!"
        : feedback.outcome.finalized
          ? "Let's keep going."
          : "We can try again."
    : "";

  return (
    <section
      className={settings ? "match-studio sensory-surface" : "match-studio"}
      {...(settings && sensoryAttributes(settings))}
      aria-label={title}
      data-contrast={session?.sensory.contrast}
      style={
        {
          "--match-scale":
            settings?.imageScale ?? session?.sensory.imageScale ?? 1,
        } as CSSProperties
      }
    >
      <h2 ref={heading} tabIndex={-1}>
        {waiting
          ? trial?.instruction
          : paused
            ? "Activity paused"
            : completed
              ? "Activity completed"
              : ended
                ? "Activity ended"
                : title}
      </h2>
      {!session && (
        <button type="button" disabled={locked} onClick={() => start()}>
          Start activity
        </button>
      )}
      {waiting && trial && session && (
        <>
          {trial.instructionAudio &&
            volume > 0 &&
            session.support.allowReplayInstruction && (
              <MediaPreview
                key={trial.id}
                id={trial.instructionAudio}
                type="AUDIO"
                title="Instruction audio"
                scope={mediaScope}
                audioRef={attachAudio}
                replayOnly
              />
            )}
          <p className="match-progress">
            Trial {feedback?.position ?? session.position} of {session.count}
          </p>
          <div className="match-sample">
            <span>Sample</span>
            <StimulusRenderer stimulus={trial.sample} mediaScope={mediaScope} />
          </div>
          <div
            className="match-options"
            role="group"
            aria-label="Answer options"
          >
            {trial.options.map((option) => (
              <button
                type="button"
                key={option.id}
                aria-disabled={locked || Boolean(feedback)}
                aria-pressed={Boolean(
                  feedback && attempt?.selected === option.id,
                )}
                data-hint={attempt?.hintOptionId === option.id}
                onClick={() => {
                  if (!locked && !feedback) interact(trial, option.id);
                }}
              >
                <StimulusRenderer
                  stimulus={option.stimulus}
                  mediaScope={mediaScope}
                />
                {Boolean(feedback && attempt?.selected === option.id) && (
                  <span>Selected</span>
                )}
                {attempt?.hintOptionId === option.id && <span>Hint</span>}
              </button>
            ))}
          </div>
          <div className="match-controls">
            {session.support.allowReplayInstruction && (
              <button
                type="button"
                disabled={locked}
                onClick={() => {
                  focusInstruction();
                  const recording = audio.current;
                  if (recording) {
                    recording.currentTime = 0;
                    recording.volume = volume;
                    void recording.play().catch(() => {
                      /* The instruction remains available as text. */
                    });
                  }
                  emit("instruction-presented");
                }}
              >
                Replay instruction
              </button>
            )}
            {session.support.hint !== "DISABLED" &&
              !feedback &&
              !attempt?.hintOptionId &&
              (session.support.hint !== "AFTER_INCORRECT" ||
                Boolean(attempt?.attempts)) && (
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => interact(trial)}
                >
                  Show hint
                </button>
              )}
          </div>
        </>
      )}
      {settings?.mascotVisible && (
        <Mimo
          state={mimoEvent ? mimoState[mimoEvent] : "IDLE"}
          message={
            mimoEvent === "lesson-completed"
              ? "You finished the activity!"
              : mimoEvent === "answer-evaluated"
                ? feedbackText
                : undefined
          }
        />
      )}
      <div className="match-feedback" role="status">
        {waiting &&
          (feedbackText ||
            (attempt?.hintOptionId ? "One option is marked as a hint." : ""))}
        {busy && (preview ? " Working…" : " Saving…")}
      </div>
      {error && <p role="alert">{error}</p>}
      {session &&
        !session.assignmentAvailable &&
        (paused || session.status === "IN_PROGRESS") && (
          <p>
            This assignment is no longer available. You can end the session.
          </p>
        )}
      <div className="match-controls">
        {canRetry && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (retry.current) void perform(retry.current);
            }}
          >
            Retry last action
          </button>
        )}
        {waiting && feedback && (
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              if (feedback.outcome.finalized && !session?.trial)
                control("complete");
              else {
                setFeedback(undefined);
                emit("instruction-presented");
                focusInstruction();
              }
            }}
          >
            {continueLabel}
          </button>
        )}
        {session?.status === "IN_PROGRESS" &&
          !trial &&
          session.assignmentAvailable && (
            <button
              type="button"
              disabled={locked}
              onClick={() => control("complete")}
            >
              Finish activity
            </button>
          )}
        {session?.status === "IN_PROGRESS" && (
          <button
            type="button"
            disabled={locked}
            onClick={() => control("pause")}
          >
            Pause
          </button>
        )}
        {paused && session.assignmentAvailable && (
          <button
            type="button"
            disabled={locked}
            onClick={() => control("resume")}
          >
            Resume
          </button>
        )}
        {(paused || session?.status === "IN_PROGRESS") && (
          <button
            type="button"
            disabled={locked}
            onClick={() => control("end")}
          >
            End activity
          </button>
        )}
        {preview && (completed || ended) && (
          <button type="button" disabled={locked} onClick={() => start()}>
            Restart preview
          </button>
        )}
      </div>
    </section>
  );
}
