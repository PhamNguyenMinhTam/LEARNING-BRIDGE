# UI redesign specification

## Findings

The previous public and work areas used the same top navigation and card rhythm. Guide creation, editing, and review lacked a consistent action zone. Search filters and the discovery content competed against large colored surfaces. The 2D Bri and its prominent controls occupied space reserved for discovery. Existing API boundaries, state transitions, authentication, and review rules remain source contracts.

## Shared foundation

Use deep ink on near-white surfaces, a single violet primary action, and semantic green, amber, and muted coral badges with text. The scale is 4, 8, 12, 16, 24, 32, and 48 px. Public content is capped at 1200 px with 32 px desktop and 16 px phone gutters. The workspace uses a 224 px navigation rail, a capped reading area, and a top-band menu on narrow screens. Controls have a 44 px minimum height. Cards use 16 or 24 px padding. Filters precede content and pagination follows it.

Use a single family of rounded outline icons. Primary, secondary, and destructive actions are distinguishable by label and color. Use 125 ms feedback, 210 ms standard transitions, and 360 ms for larger entrance motion. Focus remains visible in reduced motion. Dialogs place the title and close control at the top and put cancel before confirm.

## Role composition

- Learner uses an asymmetric discovery hero, illustrated subject portals, a lesson route, comparable search results, and a reading-first guide. Requirements preserve assessment and gap semantics. The reserved Bri stage accompanies discovery without covering controls.
- Instructor uses a neutral workspace, status tabs, a recent-work list, and one authoring navigation. The editor has a sticky save/preview bar, section saves, and one coverage inspector. The mobile inspector uses selectors instead of a wide matrix.
- Admin uses the same navigation rail, prioritized queues, readable tables, and one review decision area. Feedback and pilot data stay grounded in actual API results.

## Bri and audio

Bri uses procedural WebGL arch geometry and reusable rounded meshes. It loads after critical content, draws only in a small canvas, caps device pixel ratio and pauses when hidden or offscreen. Reduced motion draws a static pose. A static SVG is the fallback when rendering cannot start. Sound remains opt-in through separate music and effect channels. No setting is required for Bri to appear. See [learner experience](learner-experience.md) for behavior and [local demo](local-frontend-demo.md) for testing.

## Representative review

Compare the learner home at 1440 px and the instructor editor and admin review at 1024 px, then check all three at 390 px. The design priority is discovery and search for learners, saving the current section for instructors, and reading the evidence before making a decision for admins.

| Observed in the first browser pass | Revision |
| --- | --- |
| The audio invitation competed with search and reduced motion shrank the focal mascot. | Make the optional audio action secondary and keep a centered, full-size still in the reserved scene. |
| The phone editor's save toolbar could crowd inputs and its save label wrapped in the revised balanced layout. | Use a shorter label, compact equal-width actions and scroll padding for keyboard focus. |
| On narrow screens the checklist preceded the material it describes. A generic header style also boxed the title. | Keep reading content first, give the decision section an explicit jump link, and use an unboxed page heading. |

## Interface guideline review

Reviewed the [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md) against the edited UI. The shared patterns use native links and controls, visible focus, labeled inputs, inline or live status, and confirmation for destructive actions. The review added keyboard scroll clearance, compound touch feedback, contained dialog scrolling, native select colors, tabular numeric formatting, and a four-second cap per automatic Bri pose. Browse filters and pagination retain URL state. The keyboard menu and decision jump should be tested again after any layout or breakpoint change. This is a targeted review and browser smoke check rather than a complete accessibility certification.
