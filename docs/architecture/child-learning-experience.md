# Child learning experience

Sensory Studio uses the selected child in Patient Hub or the Parent workspace. Edit the draft and select **Save settings** to persist it. **Restore defaults** prepares a draft for review. The studio asks before leaving a changed draft. A stale revision receives HTTP 409. Leave and reopen the studio to load the current revision.

| Setting    | Behavior                                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Theme      | Botanical, Ocean, Cloud or Lavender. Existing neutral profiles use the Cloud palette. Themes style the interface and preserve educational stimulus colors. |
| Image size | Normal and Large scale the sample and choices together. Legacy scale values between 0.8 and 1.5 remain valid.                                              |
| Audio      | Optional instruction playback at 0–100% volume. Playback starts with **Replay instruction** when supported. Text remains available.                        |
| Motion     | Normal, Reduced or Disabled. The browser's reduced-motion preference suppresses decorative animation.                                                      |
| Decoration | Show soft background shapes or use a plain background. Existing low-decoration profiles use a plain background.                                            |
| MIMO       | Show or hide the companion. Instructions, help and feedback remain in the runtime.                                                                         |

The preview runs a bundled animal activity in memory through Match Studio. New learning sessions freeze the sensory revision, lesson version and published support rules. The child home reads current settings each time it opens. An in-progress activity keeps its original snapshot on resume.

## Restricted access

In Parent Workspace, select a child in the header. **Overview** opens the Child Learning Space activity list through **Launch Child Mode**. An eligible card in **Assigned Lessons** opens that specific activity through **Start Learning**. Both routes use the same restricted credential, lesson eligibility checks and secure exit. Parents return to adult tools by signing in again.

A parent selects an active child and chooses **Launch Child Mode**. The server rotates the browser's HttpOnly credential and scopes the session to the selected child. The adult token from that browser stops resolving. The restricted credential expires within two hours and is subject to authentication idle expiry. The server checks live guardian authority and session status when serving assignments, trial actions and media. Production Matching routes require the restricted credential. Development and test also retain the prior adult practice entry point.

**Take a break** pauses the home experience. **Pause** and **Resume** control the current learning session. **End activity** saves any partial result and closes the session. **Parent sign-in** revokes the restricted credential and returns to login. Leaving Child Mode can preserve an unfinished activity for a subsequent authorized launch. Other signed-in browsers have independent sessions.

## MIMO

| State    | Trigger                                                                           |
| -------- | --------------------------------------------------------------------------------- |
| IDLE     | Waiting on the activity screen or after the welcome settles                       |
| WELCOME  | Entering the child home or approaching an activity card                           |
| GUIDING  | Starting or resuming an activity, replaying instructions, or advancing to a trial |
| HELPING  | The runtime accepts a configured hint request                                     |
| FEEDBACK | The runtime evaluates an answer or confirms completion                            |
| RESTING  | Pausing an activity or taking a break on the child home                           |

MIMO uses SVG expressions and brief CSS animations. Its feedback follows the published support setting, including neutral feedback. Leaving an activity drops its companion state. MIMO dialogue is text for this MVP.

## Synthetic demo profiles

The matching demo seed reuses the existing synthetic display names and access grants. It initializes only unedited baseline sensory rows and keeps published demo records across reruns.

| Existing profile | Theme and settings                                                                              | Demo activity              |
| ---------------- | ----------------------------------------------------------------------------------------------- | -------------------------- |
| Juniper Example  | Botanical, normal image size, 40% instruction audio, normal motion, decoration and MIMO visible | Recognize Animals          |
| Rowan Example    | Ocean, large images, muted audio, reduced motion, plain background and MIMO visible             | Identify Shapes            |
| Robin Example    | Lavender, large images, muted audio, disabled motion, plain background and MIMO hidden          | Recognize Familiar Objects |

[API details](../api/lesson-studio-api.md) · [Verification report](../testing/child-learning-experience-test-report.md)
