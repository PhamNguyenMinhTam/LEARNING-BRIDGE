# Learner experience

Try the local demo at http://127.0.0.1:3000/. See [the local demo guide](local-frontend-demo.md) for restarting the app.

## Bri

Bri is an original interactive SVG companion built from separate eyes, eyelids, arms, feet and a coral bookmark scarf. One controller places Bri in a fixed layer above the learner content. Links, controls and text remain normal page elements. Only Bri and the speech dismiss button take pointer input.

- Hover or keyboard-focus a subject, lesson, result, requirement or resource. Bri looks for an adjacent space, flies there, and gestures without delaying navigation. Search focus attracts Bri once. Typing sends it back to the dock.
- Selecting a requirement highlights the same resources the existing mapping rules identify. A partial-match cue is shown only for a resource with a partial mapping. Self-check feedback reacts to the selected option, and the feedback form celebrates only after the API confirms the submission.
- Click or press Enter on Bri for a greeting. Use **Cho Bri nghỉ** to hide it, or dismiss individual speech bubbles with **Đóng lời nhắn của Bri**.

Desktop movement changes targets without resetting to the original point. Touch reactions are compact and use taps. Reduced motion uses immediate placement with static poses. When space is tight, Bri uses an available dock and omits the bubble if there is nowhere safe for it. It can hide when both adjacent positions and the dock are occupied. Dialogs suppress the companion. Speech is fixed Vietnamese text, with a cooldown independent of movement. No conversation or voice synthesis is involved.

## Audio and privacy

The existing independent music and effects controls are under **Âm thanh & chuyển động**. A first visit remains silent until **Bật âm thanh** is chosen or the audio controls receive explicit activation. Synthesized music and cues are original, use no external media, and pause in hidden tabs. Hover never triggers audio.

Only experience preferences are stored locally. Bri does not store answers, learner identity, or progress. Its reactions do not add tracking events or modify course data, and it does not run in instructor or admin workspaces.
