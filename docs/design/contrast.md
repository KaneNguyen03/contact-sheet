# Contrast of the design tokens

Measured for [the design brief](brief.md) with the WCAG 2.2 relative luminance formula on the hex values in [`src/styles/tokens.css`](../../src/styles/tokens.css), by a short Node script that reads both schemes. The translucent scrim is composited over white and over mid-grey, and the worse ratio is listed. Text needs 4.5:1; borders, marks and focus indicators need 3:1.

## Text, 4.5:1

| Foreground on background       | Used for                                 | Light   | Dark    |
| ------------------------------ | ---------------------------------------- | ------- | ------- |
| ink on page                    | body text, headings                      | 15.23:1 | 15.34:1 |
| ink on surface                 | cards, search field, answer              | 16.90:1 | 14.23:1 |
| ink on sunken                  | attached photo chip, notes band          | 13.55:1 | 12.69:1 |
| ink-muted on page              | secondary text, frame edge strip         | 6.27:1  | 7.48:1  |
| ink-muted on surface           | facts labels, answer footer, placeholder | 6.95:1  | 6.94:1  |
| ink-muted on sunken            | state labels in the notes band           | 5.57:1  | 6.19:1  |
| accent-ink on page             | red text and icons                       | 6.10:1  | 7.46:1  |
| accent-ink on surface          | red icons in cards                       | 6.77:1  | 6.92:1  |
| on-accent on accent            | citation numbers                         | 5.88:1  | 6.76:1  |
| on-inverse on inverse          | primary button, "Both", selected filter  | 15.23:1 | 15.34:1 |
| ink on accent-tint             | matched words                            | 13.86:1 | 12.59:1 |
| ink on caution-tint            | "Weak match" label                       | 14.40:1 | 11.53:1 |
| on-film on film                | edge numbers on the film strip           | 13.83:1 | 16.01:1 |
| accent-ink on accent-tint      | defined for later use                    | 5.55:1  | 6.12:1  |
| on-accent on accent-strong     | defined for later use (hover)            | 7.63:1  | 8.26:1  |
| caution on page                | defined for later use                    | 5.25:1  | 9.18:1  |
| on-scrim on scrim over a photo | defined for later use (text over photos) | 5.11:1  | 7.14:1  |

## Borders, marks and focus, 3:1

| Foreground on background | Used for                                  | Light   | Dark    |
| ------------------------ | ----------------------------------------- | ------- | ------- |
| line-strong on page      | search field, chip and button borders     | 3.28:1  | 4.11:1  |
| line-strong on surface   | borders inside cards                      | 3.64:1  | 3.81:1  |
| ink on page              | focus outline                             | 15.23:1 | 15.34:1 |
| ink on surface           | focus outline inside the search field     | 16.90:1 | 14.23:1 |
| ink against line-strong  | search field border when it takes focus   | 4.64:1  | 3.73:1  |
| accent on page           | pencil rings, active navigation underline | 5.30:1  | 6.66:1  |
| accent on surface        | pencil rings in cards                     | 5.88:1  | 6.17:1  |
| mark-on-film on film     | the ring on the film strip                | 6.11:1  | 7.08:1  |
| caution on caution-tint  | weak-match border and icon                | 4.97:1  | 6.90:1  |
| caution on surface       | border of the weak answer                 | 5.83:1  | 8.51:1  |

## Decorative

The skeleton fill (1.21:1 light, 1.29:1 dark) and hairline dividers carry no meaning: loading is announced by the status line, and no divider is the only sign of a control. The highlight behind matched words is 1.10:1 to 1.22:1 against the page or a card, so it is never the only sign: matched words are also set semibold in full ink, against the muted regular text around them.
