# Paperlane design system

Paperlane is a browser-based PDF workbench. The primary flow is choose an operation, add files, adjust settings, process, and download. The interface draws on a letterpress desk: dark ink for navigation and primary actions, parchment for documents, and a copper stamp for the featured task. Color marks the next action without competing with the PDF preview.

## Palette

| Role | Color | Use |
| --- | --- | --- |
| Aubergine | `#302734` | Header, active navigation, primary actions |
| Canvas | `#eae4e1` | Page background |
| Parchment | `#f8f3ea` | Work areas and tool index |
| Lilac gray | `#e6dce2` | Inset fields and quiet selection states |
| Ink | `#2b2630` | Primary text |
| Muted ink | `#655d65` | Supporting text |
| Copper stamp | `#984e34` | Featured Merge entry point |
| Antique gold | `#d6a86a` | Brand mark on dark header |

## Structure

- The catalog starts with one practical introduction and a Merge PDF entry point. Ready tools appear first; planned tools require an explicit reveal.
- Categories guide browsing. The tool index uses rows so names and descriptions can be scanned without a wall of equal-sized cards.
- A tool opens a focused intake page without the catalog header or footer. Once files are selected, the page becomes a document workspace: file controls and a large source preview on the left, operation settings and processing on the right. On narrow screens, the preview precedes settings in reading and focus order.
- Browser processing and download states should always be explained in plain language. Color is paired with labels and icons so status is understandable without color vision.

## Type and interaction

- Barlow carries short headings and operation names. Source Sans 3 carries controls and explanations.
- Buttons and fields have visible keyboard focus. Navigation includes a skip link. All file ordering and page operations retain button alternatives to dragging.
- Motion responds to user actions and is reduced when the browser requests reduced motion.
- Text pairings are checked against WCAG AA contrast. Ink on parchment exceeds 13:1; muted ink on parchment exceeds 5:1; copper on parchment exceeds 5:1. The warm analogous surfaces keep the work area quiet while the darker aubergine and copper distinguish action levels.
