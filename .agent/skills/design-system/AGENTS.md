# Design System Agent Rules

> Generated from 10 source rules for design-system v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| critical | reference | [Enforce Keyboard Focus Rings, Semantic Landmarks, and ux-audit](rules/accessibility-and-focus-rings.md) | Preserve >=3:1 :focus-visible outlines, prefer native semantic HTML over ARIA, label icon-only buttons, trap/restore modal focus, and run ux-audit alongside rendered accessibility checks. |
| critical | reference | [Build Accessible Color Systems, OKLCH Palettes, and Dark Mode](rules/color-systems-and-contrast.md) | Build perceptually uniform OKLCH palettes using dominant/neutral/accent proportions, enforce WCAG 2.2 contrast ratios, adapt dark-mode surfaces and saturation, and avoid color-only state cues. |
| high | reference | [Design Compositor-Only Motion and Reduced-Motion Fallbacks](rules/motion-and-reduced-motion.md) | Use restrained, purpose-driven animations (150-300ms) restricted to GPU-composited transform and opacity, native CSS scroll-timeline where suitable, and mandatory prefers-reduced-motion fallbacks. |
| high | reference | [Structure 3-Tier Design Tokens and Visual Spec Extraction](rules/token-architecture-and-extraction.md) | Organize design tokens across primitive, semantic, and scoped component tiers with full theme parity, and extract reference screenshots systematically into tokens before coding. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | decision | [Adapt Visual Density and Hierarchy by Product Domain](rules/domain-design-patterns.md) | Select density, color temperature, typography scale, and layout structure to fit the product domain (SaaS dashboard, e-commerce, landing page, developer tool, or editorial) rather than applying one ge |
| standard | reference | [Architect Spatial Composition, Spacing Grids, and Container Queries](rules/spatial-composition-and-layout.md) | Anchor layouts to a 4px/8px spacing rhythm, combine CSS Grid macro-structures with @container queries for portable components, and balance intentional visual hierarchy with whitespace. |
| standard | reference | [Specify Complete Component States, Usable Forms, and Ethical Trust](rules/trust-forms-and-states.md) | Define all interactive and async states for every component, build accessible forms with visible labels and actionable inline validation, and communicate trust transparently without dark patterns. |
| standard | reference | [Establish Modular Typography Scales, Fluid Sizing, and Reading Rhythm](rules/typography-scale-and-rhythm.md) | Pair <=2 intentional typefaces with a modular scale, zoom-safe fluid clamp() sizing, 45-75ch body measure, role-specific line-height, variable WOFF2 loading, and tabular numerals. |
| standard | reference | [Apply UX Laws and Minimize Extraneous Cognitive Load](rules/ux-laws-and-cognitive-load.md) | Reduce decision friction using Hick's Law, Fitts's Law, chunking, Von Restorff CTA isolation, Serial Position ordering, and Jakob's Law while removing extraneous visual noise. |
| standard | reference | [Apply Visual Elevation, Glassmorphism, and Surface Restraint](rules/visual-effects-and-surfaces.md) | Communicate depth with subtle layered shadows in light mode and tonal elevation in dark mode, apply backdrop-filter glass sparingly with contrast guarantees, and avoid low-contrast neomorphism. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
