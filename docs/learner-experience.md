# Learner experience

Try the local demo at http://127.0.0.1:3000/ and open the learner catalog, search, or a published guide. Setup and restart steps are in [the local demo guide](local-frontend-demo.md).

## Bri and motion

Bri uses an original procedural WebGL arch with separately posed eyes, arms, feet, and a coral bookmark scarf. A static inline SVG covers unsupported or lost WebGL contexts. The learner controller uses idle, greeting, flying, curious, pointing, thinking, celebrating, reassuring, and resting poses. It flies briefly inside the homepage illustration. At sufficiently wide viewport sizes, it can travel along the clear right gutter toward a visible result, selected requirement, or resource link. Smaller viewports use the inline dock, with gaze and pointing reactions. Hover is debounced, keyboard focus also gets a gaze reaction, and navigation never waits for Bri.

Opening a requirement highlights positively matched resources. The summary and mapping text retain the original distinctions among covered, partial, not covered, and unassessed. A local self-check plays a short celebration or a reassuring response. Feedback celebrates only after the server confirms submission. Speech contains fixed Vietnamese text and can be dismissed. Learner motion does not produce tracking events.

Bri is active by default. Use **Âm thanh & chuyển động** to reduce motion. System reduced-motion takes precedence. Reduced mode uses a static position, no flight or bounce, no animated route, and no answer stars. Essential information is always available as text.

## Audio

First visit offers **Bật âm thanh** and **Để sau**. The app stays usable silently. Enable music and effects together from the invitation or independently from **Âm thanh & chuyển động**. Each channel has its own volume. **Tắt toàn bộ âm thanh** stops both channels. After navigation or reload, click **Cho phép phát âm thanh** if saved settings are enabled. Browsers require an explicit action on each page before the audio context is started.

Music is a short original Web Audio arpeggio. Interaction cues use short synthesized notes with gain envelopes. The SVG illustrations and audio patterns are authored in this repository. There are no third-party audio files, external requests for media, or licensed music dependencies. Hidden tabs pause playback. There is a small cooldown and a voice limit for effects.

Only experience preferences are persisted locally. No learner identity, answers, or progress are stored. The instructor and admin workspaces do not mount the learner controller. The demo keeps pilot collection disabled unless explicitly configured separately.
