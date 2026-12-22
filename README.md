# NxtLearn AI — Mobile-First Web App (Pages 01–08)

Each screen is exported as its own separate standalone `.html` file so you can open, inspect, edit, and preview the full flow directly inside **VS Code** (with the **Live Server** extension or by opening `index.html` in a browser).

## Separate HTML Pages
| Screen | File | Description |
| :--- | :--- | :--- |
| 01 | `index.html` | Home / Landing Page (Light & Dark, 9 animated features, `Guest / Logged In` visibility rule) |
| 02 | `about.html` | About NxtLearn AI (3-step how-it-works story) |
| 03 | `features.html` | Platform Features (all 9 MVP features) |
| 04 | `contact.html` | Contact (`nextlearn.a@gmail.com` + copy button + form) |
| 05 | `signup.html` | Sign Up (logo, segmented switch, Google option, strength meter, Terms) |
| 06 | `login.html` | Login (logo, `Forgot password?`, Google option) |
| 07 | `forgot-password.html` | 3-step Forgot Password recovery flow (Email → 4-Digit Code → New Password) |
| 08 | `onboarding.html` | 5-slide Student Onboarding (3D stage, University → 3D Course/Branch/Semester dropdowns, real KTU 2024 & FYUGP subjects, Goal, Vibe + Languages, All Set) |

## Shared Assets
- `assets/nxtlearn.css` — Light (`#FFFFFF`), Dark (`#000000`), `#B5FC30` lime tokens & Signature 3-Tier Button System.
- `assets/nxtlearn.js` — Shared `localStorage` Light/Dark theme & `Guest / Logged In` auth state sync across all pages.

## How to Preview in VS Code
1. Open the folder `NxtLearn Antigravity` in VS Code.
2. Right-click **`index.html`** → **Open with Live Server** (or double-click `index.html`).
3. Clicking **Login**, **Get Started**, **Create Free Account**, **About Us**, **Features**, **Contact**, **Forgot password?**, and **Create Account** navigates cleanly between all separate `.html` pages.
4. Once logged in, all **Login** and **Sign Up** buttons hide automatically across `index.html`, `about.html`, `features.html`, and `contact.html`.
