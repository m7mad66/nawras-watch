# Nawras Watch — Colour Palette & Typography Guide

This guide defines the visual identity for the **Nawras Watch** Streamlit web app (Al Dhafra, Abu Dhabi). The style is clean, modern, and institutional—built for municipality clean-up teams and hackathon judges.

---

## Brand Colours

| Name | Hex | RGB | Where It Is Used |
|---|---|---|---|
| **Sea Blue** | `#0B4F6C` | `11, 79, 108` | Main brand colour: app header/banner background, app icon backdrop, primary buttons, section titles, active navigation accents, and table headers. |
| **Sand** | `#E9D8A6` | `233, 216, 166` | Coastal accent: shoreline shapes in the logo/banner, subtle callout cards, secondary highlights, and light divider bars. *(Avoid using Sand for small body text on white backgrounds.)* |
| **White** | `#FFFFFF` | `255, 255, 255` | Main page background, data cards, map frame, and text/icons placed on top of Sea Blue `#0B4F6C`. |
| **Dark Text** | `#1B1B1B` | `27, 27, 27` | Primary body copy, metric values, table contents, and the word `"Watch"` in the transparent logo. |

---

## Urgency Status Colours

These three colours carry strict operational meaning across the map pins, urgency badges, tables, and PDF report. Do not use them for decorative elements.

| Status | Name | Hex | RGB | Meaning & Usage |
|---|---|---|---|---|
| **Red** | **Urgent / Emergency** | `#DC2626` | `220, 38, 38` | **Clean up now** — Red urgency band and oil sheen emergencies (map pins, urgent badges, emergency alert banners). |
| **Amber** | **Medium Priority** | `#F59E0B` | `245, 158, 11` | **Check soon** — Amber urgency band (map pins, watch-list badges, follow-up rows). |
| **Green** | **Low Priority** | `#16A34A` | `22, 163, 74` | **Low priority** — Green urgency band and cleared/low-risk sites (map pins, status badges). |

---

## Recommended Font (Free Google Font)

- **Font:** **Inter** ([Google Fonts — Inter](https://fonts.google.com/specimen/Inter))
- **Why Inter:** Free, open-source, designed specifically for computer and phone screens. It gives a calm, trustworthy government/dashboard feel and includes clean aligned digits (`tabular-nums`) so GPS coordinates, scores, and counts line up neatly in tables.
- **Recommended Weights:**
  - `700` (Bold) — App title (`Nawras Watch`), KPI numbers, section headers
  - `600` (SemiBold) — Table headers, status badges, subheadings
  - `400` / `500` (Regular / Medium) — Body text, labels, map popups
- **CSS Fallback Stack:** `'Inter', 'Segoe UI', system-ui, -apple-system, Helvetica, Arial, sans-serif`

---

## Optional Streamlit Theme Snippet (`.streamlit/config.toml`)

```toml
[theme]
primaryColor = "#0B4F6C"
backgroundColor = "#FFFFFF"
secondaryBackgroundColor = "#F8F6F0"
textColor = "#1B1B1B"
font = "sans serif"
```
