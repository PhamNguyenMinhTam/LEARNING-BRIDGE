# Design tokens

The default Botanical theme uses Soft Botanical palette values in `frontend/src/styles/tokens.css`.

| Palette color | Value     |
| ------------- | --------- |
| Warm Ivory    | `#F7F6F0` |
| Sage Green    | `#B9CDB9` |
| Mist Blue     | `#C7DBE8` |
| Soft Sand     | `#DFD0BA` |
| Muted Lilac   | `#D5CDE3` |
| Deep Forest   | `#345640` |
| Deep Slate    | `#293D46` |
| White         | `#FFFFFF` |

Use semantic properties for surfaces, text, actions, focus, borders, and feedback states. The same file defines spacing, corner radii, heading and body font stacks, a surface shadow, and a motion duration. Tailwind 4 exposes common semantic colors through `@theme inline`. Nunito and Be Vietnam Pro use system fallbacks. Focus uses a visible outline, status includes text, and the system reduced-motion setting disables CSS animations and transitions.

Future Ocean, Cloud, and Lavender presets can override semantic UI properties using the `data-theme` hook. Store colors that determine learning outcomes in the learning content so their meaning remains independent of the UI palette.
