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

Bri follows major learner targets using one interactive SVG layer. Its dock and speech bubble use available space around controls. Reduced motion uses static poses and direct placement. See [learner experience](learner-experience.md) and the [local demo](local-frontend-demo.md).

## Representative review

Compare the learner home at 1440 px and the instructor editor and admin review at 1024 px, then check all three at 390 px. The design priority is discovery and search for learners, saving the current section for instructors, and reading the evidence before making a decision for admins.

| Observed in the first browser pass | Revision |
| --- | --- |
| The audio invitation competed with search and reduced motion shrank the focal mascot. | Make the optional audio action secondary and keep a centered, full-size still in the reserved scene. |
| The phone editor's save toolbar could crowd inputs and its save label wrapped in the revised balanced layout. | Use a shorter label, compact equal-width actions and scroll padding for keyboard focus. |
| On narrow screens the checklist preceded the material it describes. A generic header style also boxed the title. | Keep reading content first, give the decision section an explicit jump link, and use an unboxed page heading. |

## Interface guideline review

Reviewed the [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md) against the edited UI. The shared patterns use native links and controls, visible focus, labeled inputs, inline or live status, and confirmation for destructive actions. The review added keyboard scroll clearance, compound touch feedback, contained dialog scrolling, native select colors, tabular numeric formatting, and bounded Bri reactions. Browse filters and pagination retain URL state. The keyboard menu and decision jump should be tested again after any layout or breakpoint change. This is a targeted review and browser smoke check rather than a complete accessibility certification.

## Visual refinement checklist

Baseline: the enclosing lavender hero, oversized audio invitation and repeated colored grids compete with the learner search. Course resources repeat across guide sections. Workspace panels and floating save controls carry similar visual weight, which weakens the progression from reading to editing or decision. Current decoration is largely a set of simple corner marks, while type and motion differ little between a secondary label and a display headline.

- Establish ink and violet tokens, quieter workspace surfaces, a fixed learner backdrop, and one contrast-checked action color.
- Refine the learner home and guide, instructor editor, and admin review first. Keep the primary action and source information in their workflow order.
- Inspect at desktop, laptop and phone widths. Simplify remaining lists and dashboard copy using the same component system.
- Check reduced motion, safe Bri redirection, keyboard focus, dialogs, and the three role workflows on the existing local demo.
