# ISD Lab Attendance Design System

## Principles

- Dark mode is the primary experience.
- Neutral surfaces take priority over decorative effects.
- Emerald is the primary action and success accent.
- Information density stays compact and readable.
- Borders define structure; avoid floating-card layouts.
- State, error, and feedback colors are restrained and consistent.

## Tokens

The design system uses CSS custom properties from `webapp/src/app/globals.css`.

### Surfaces

- `--ds-bg`: Page background.
- `--ds-bg-subtle`: Table headers and secondary controls.
- `--ds-sidebar`: Application sidebar.
- `--ds-surface`: Cards and controls.
- `--ds-surface-raised`: Dialogs and elevated surfaces.
- `--ds-surface-hover`: Hover surface.

### Borders and Text

- `--ds-border`
- `--ds-border-strong`
- `--ds-text`
- `--ds-text-secondary`
- `--ds-text-muted`

### Semantic Colors

- `--ds-accent`
- `--ds-success`
- `--ds-warning`
- `--ds-error`
- `--ds-info`

Each semantic color has a matching `*-soft` background token.

### Shape and Density

- Control height: `36px`
- Small radius: `6px`
- Medium radius: `8px`
- Large radius: `12px`
- Elevated radius: `16px`

The `--ds-space-*` scale is: `4`, `8`, `12`, `16`, `20`, `24`, `32`, and `40px`.

The typography scale is `12`, `14`, `16`, `18`, `20`, `24`, and `30px`.

## Reusable Components

Import components from `webapp/src/components/ui/index.tsx`.

Available exports:

- `Button`
- `Input`
- `Textarea`
- `Select`
- `SearchField`
- `Label`
- `Card`
- `Badge`
- `StatusIndicator`
- `Table`
- `TableElement`
- `Tabs`
- `Tooltip`
- `Dialog`
- `ConfirmDialog`
- `Toast`
- `ToastViewport`
- `Skeleton`
- `EmptyState`
- `ErrorState`
- `Pagination`
- `Breadcrumbs`

## Usage

Use the CSS utility classes directly when composing a page:

- Buttons: `ds-button`, `ds-button-primary`, `ds-button-secondary`, `ds-button-ghost`, `ds-button-danger`
- Controls: `ds-control`
- Labels: `ds-label`
- Cards: `ds-card`, `ds-card-raised`
- Badges: `ds-badge`, `ds-badge-neutral`, `ds-badge-success`, `ds-badge-warning`, `ds-badge-error`, `ds-badge-info`
- Tables: `ds-table`
- Tabs: `ds-tabs`, `ds-tab`
- States: `ds-skeleton`, `ds-empty`, `ds-error-state`

Use the exported components for accessible interaction behavior and consistent markup.

## Accessibility

- Interactive controls have visible keyboard focus.
- Dialogs support Escape-to-close and focus management.
- Tabs expose `role="tab"` and `aria-selected`.
- Status and error messages use appropriate live regions or roles.
- Reduced-motion preferences disable pulsing and transitions.
- Native inputs and selects remain available for browser and assistive technology support.
