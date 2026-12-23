---
name: "AHVANAM Hospitality"
description: "Refined hospitality SaaS design system for AHVANAM Restaurant Order Management System built on Pale Pine Green (#E6F1E2), Deep Burgundy (#650018), and Warm Oat Cream (#E8CDB0), paired with crisp White (#FFFFFF) surfaces, Dark Charcoal (#292522) typography, Muted Burgundy (#8A394B) accents, and Soft Sage (#C9DCC4) borders."
---

## Overview

AHVANAM is a luxury restaurant operations and order management platform built for owners, floor managers, and administrators. The interface balances operational clarity with warm hospitality—pairing a Pale Pine Green (`#E6F1E2`) canvas and crisp White (`#FFFFFF`) or Warm Oat Cream (`#E8CDB0`) layered cards with Dark Charcoal (`#292522`) body typography and Deep Burgundy (`#650018`) headings for high-speed legibility during busy dining service.

The visual language anchors navigation in a Deep Burgundy (`#650018`) sidebar with Warm Oat Cream (`#E8CDB0`) active-item highlights, Soft Sage (`#C9DCC4`) borders and dividers, and Muted Burgundy (`#8A394B`) secondary accents. Operational table and order statuses remain distinct (refined green, muted crimson, warm amber, and sophisticated blue) so floor staff can read live service states at a glance.

## Colors

```yaml
colors:
  pine-green: "#E6F1E2"
  deep-burgundy: "#650018"
  oat-cream: "#E8CDB0"
  muted-burgundy: "#8A394B"
  soft-sage: "#C9DCC4"
  charcoal: "#292522"
  gold: "#B9923B"
  gold-soft: "#E8CDB0"
  on-gold-soft: "#650018"
  emerald-bright: "#1A6B4A"
  status-available: "#1A6B4A"
  on-status-available: "#FFFFFF"
  status-available-bg: "#DCF0E6"
  on-status-available-bg: "#0B3D28"
  status-occupied: "#A61C34"
  on-status-occupied: "#FFFFFF"
  status-occupied-bg: "#FCE8EC"
  on-status-occupied-bg: "#650018"
  status-reserved: "#B86510"
  on-status-reserved: "#0E0E0E"
  status-reserved-bg: "#FDF0DF"
  on-status-reserved-bg: "#633103"
  status-billing: "#1E50B5"
  on-status-billing: "#FFFFFF"
  status-billing-bg: "#E8EFFD"
  on-status-billing-bg: "#102B66"
  light:
    primary: "#650018"
    on-primary: "#FFFFFF"
    primary-container: "#E8CDB0"
    on-primary-container: "#650018"
    secondary: "#8A394B"
    on-secondary: "#FFFFFF"
    secondary-container: "#E6F1E2"
    on-secondary-container: "#292522"
    tertiary: "#4A5D44"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#DDEBD9"
    on-tertiary-container: "#1F2B1C"
    error: "#A61C34"
    on-error: "#FFFFFF"
    error-container: "#FCE8EC"
    on-error-container: "#650018"
    background: "#E6F1E2"
    on-background: "#292522"
    surface: "#E6F1E2"
    surface-dim: "#D8E7D3"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F3F8F1"
    surface-container: "#E8CDB0"
    surface-container-high: "#DFBE9B"
    surface-container-highest: "#C9DCC4"
    on-surface: "#292522"
    surface-variant: "#C9DCC4"
    on-surface-variant: "#574F4A"
    outline: "#7A7069"
    outline-variant: "#C9DCC4"
    inverse-surface: "#650018"
    inverse-on-surface: "#FFFFFF"
    inverse-primary: "#E8CDB0"
    shadow: "#292522"
    scrim: "#292522"
```

## Typography

**Wix Madefor Display** gives headings and KPI numerals a crisp geometric presence, **Instrument Sans** delivers clean legibility across dense tables and forms, and **Spline Sans Mono** aligns order IDs, timestamps, and currency figures with `tabular-nums`.

Icons: Lucide

```yaml
typography:
  display-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

The application uses a persistent `256px` left sidebar on desktop (`lg:` and above, collapsing into a slide-over drawer on mobile/tablet) paired with a sticky `72px` top navigation bar and a fluid `12-column` main content grid on an `8px` spacing scale (`4px` half-step for micro-alignments).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on **tonal surface steps** (`surface` -> `surface-container-low` -> `surface-container-lowest`) combined with **subtle glassmorphism** (`backdrop-blur-md` on translucent white/warm-ivory `85%` surfaces) for the sticky top bar, detail drawers, and modal overlays. Cards rest on `surface-container-lowest` (`#FFFFFF`) with crisp `1px` `outline-variant` borders and extra-diffused ambient navy-tinted shadows (`0 4px 20px -4px rgba(14, 27, 53, 0.06)`).

## Shapes

Generous, friendly corners keep the interface approachable for fast-paced hospitality staff while maintaining SaaS precision.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are crisp and immediate. Hover transitions on table cards, buttons, and rows complete in `120ms`, while slide-over detail drawers and confirmation modals enter smoothly over `220ms` with a decelerating curve. Only `transform`, `opacity`, and color properties are animated.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Calm, direct, and operational—written for busy restaurant managers and floor staff. Avoids marketing buzzwords.
- **Capitalisation:** Title Case for page titles and table/section headers; Sentence case for form labels, helper text, and confirmation messages.
- **Button and action labels:** Action-oriented verb phrases (`Generate Bill`, `Add New Item`, `Merge Tables`, `Complete Payment`).
- **Numbers & currency:** Consistent `$` currency formatting with two decimal places (`$142.50`) and `tabular-nums` alignment on all totals, order IDs (`#ORD-2048`), and timestamps.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
