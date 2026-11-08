/**
 * WITHDRAWN in PBGC Design System v1.1.0 (2026-11-07).
 *
 * The design system no longer ships a tailwind.config.js: v1.1.0 removed
 * the Tailwind/GSAP/lucide dependencies (see
 * docs/PBGC_DESIGN_SYSTEM_CHANGELOG.md, "Removed"). Tokens now live in
 * docs/PBGC_DESIGN_SYSTEM_tokens.json, generated CSS in
 * docs/PBGC_DESIGN_SYSTEM_tokens.css, and component styles in
 * docs/PBGC_DESIGN_SYSTEM_components.css (plain CSS, tokens only).
 *
 * This file is kept only so the old path does not silently 404. Do not
 * use it as the design system's tokens: the v1.0.0 palette it used to
 * carry (blue #003366, Public Sans, crimson #ef3f43) was superseded by
 * v1.1.0 (brand blue #002D72, Helvetica Neue / Arial, brand red
 * #E4002B accent only, error #B3001B).
 *
 * The R5 generator's office deliverable (r5-generator.html) never used
 * Tailwind — its <style> block now follows tokens.css directly. The
 * Vite dev-reference GUI (apps/r5-gui/) still builds on Tailwind; its
 * own apps/r5-gui/tailwind.config.js carries the v1.1.0 palette so the
 * dev reference matches, pending a decision to drop Tailwind there too.
 */
