import type { SensorySettings } from "@mindora/shared";
import type { MatchingEvent } from "../matching/matching-runtime";
import { useId } from "react";

export const mimoState = {
  "lesson-started": "GUIDING",
  "instruction-presented": "GUIDING",
  "hint-requested": "HELPING",
  "answer-evaluated": "FEEDBACK",
  "lesson-paused": "RESTING",
  "lesson-resumed": "GUIDING",
  "lesson-completed": "FEEDBACK",
} as const satisfies Record<MatchingEvent, string>;

type State = (typeof mimoState)[MatchingEvent] | "IDLE" | "WELCOME";
const dialogue: Record<State, string> = {
  IDLE: "",
  WELCOME: "Hello! Ready to learn?",
  GUIDING: "Look at the sample.",
  HELPING: "Let’s look at the picture again.",
  FEEDBACK: "Answer received.",
  RESTING: "We can take a break.",
};

export function sensoryAttributes(settings: SensorySettings) {
  return {
    "data-theme": settings.theme,
    "data-motion":
      settings.motionLevel === "disabled"
        ? "disabled"
        : settings.reducedMotion
          ? "reduced"
          : settings.motionLevel,
    "data-decoration": settings.decorationLevel,
  };
}

export function Mimo({ state, message }: { state: State; message?: string }) {
  const paint = useId();
  return (
    <div className="mimo" data-state={state}>
      <svg viewBox="0 0 120 115" width="96" height="92" aria-hidden="true">
        <defs>
          <linearGradient id={paint} x2="0.7" y2="1">
            <stop stopColor="#e3edde" />
            <stop offset="1" stopColor="#93b698" />
          </linearGradient>
        </defs>
        <ellipse cx="61" cy="105" rx="34" ry="4" fill="#345640" opacity=".12" />
        <g className="mimo-body">
          <path
            className="mimo-leaf"
            d="M61 33Q50 8 80 5Q86 26 61 33"
            fill="#557f5e"
          />
          <path
            d="M60 22C79 38 103 49 103 74C103 94 85 103 61 103C36 103 16 94 16 74C16 52 39 42 60 22Z"
            fill={`url(#${paint})`}
            stroke="#63856a"
            strokeWidth="2"
          />
          <path
            d="M33 65Q39 52 50 48"
            fill="none"
            stroke="white"
            strokeWidth="4"
            opacity=".54"
            strokeLinecap="round"
          />
          <g className="mimo-eyes" fill="#293d34">
            <ellipse cx="48" cy="72" rx="3" ry={state === "RESTING" ? 1 : 4} />
            <ellipse cx="73" cy="72" rx="3" ry={state === "RESTING" ? 1 : 4} />
          </g>
          <path
            d={
              state === "FEEDBACK" || state === "WELCOME"
                ? "M53 81Q61 93 69 81"
                : "M56 82Q61 87 66 82"
            }
            stroke="#293d34"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </svg>
      {(message ?? dialogue[state]) && (
        <p className="mimo-dialogue">{message ?? dialogue[state]}</p>
      )}
    </div>
  );
}
