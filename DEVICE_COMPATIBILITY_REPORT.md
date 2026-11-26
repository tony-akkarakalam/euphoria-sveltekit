# Device and browser compatibility

Chrome 158.0.8127.37 and Microsoft Edge 158.0.4370.33 ran the local adapter-node production build on Windows. This is viewport and input emulation. Firefox and Safari/WebKit were unavailable, and the audit used no physical mobile hardware or assistive technology.

## Short desktop viewport defect

At 1366 × 600 the 600 px landing viewport contained a grid extending to 690 px. The Last Signal link started at y594.8 and ended at y638.8. Focusing it scrolled the container 39 px and moved its absolute scenery top to −39 px. The uncovered bottom showed the dark document behind the intended landing footer. At 1024 × 600 the grid extended to 646 px and focus moved it 3 px. At 1024 × 400 and 1280 × 350 the effect was larger. At 1280 × 550 the previous compact breakpoint already fit. The visible controls belong to the landing footer. The game and its Canvas had not been opened. [Baseline geometry](testing/evidence/azure-readiness/before/layout.log) · [Before capture at 1366 × 600](testing/evidence/azure-readiness/before/landing-1366x600.png)

The landing now compacts the hero and vertical spacing from 650 px high on wide landscape windows, keeps scenery fixed if the landing scrolls, and uses the compact two-column layout at 475 px and below. Existing headline sizing and artwork are retained. At 1366 × 600 and 1024 × 600 the landing extent is now 600 px, and the footer controls fit at y540–584 with no focus scroll. At 1280 × 550 its extent remains 550 px, with controls at y490–534. Live resize runs also checked the 581 px breakpoint edge, 1024 × 400 at simulated 125% root font sizing, and 1280 × 350. The existing layout above the short-height breakpoints is preserved. [After capture at 1366 × 600](testing/evidence/azure-readiness/final/root/landing-1366x600.png) · [Chrome geometry](testing/evidence/azure-readiness/final/root/device-layout.json) · [Edge geometry](testing/evidence/azure-readiness/final/edge/device-layout.json)

## Executed checks

| Coverage | Locally verified |
| --- | --- |
| Mobile portrait | 320×568, 360×640, 375×667, 390×844 and 412×915. The 412×915 profile used DPR 3. Both browsers passed. |
| Tablet and laptop | 768×1024, 1024×768, 1280×720 and 1366×768. Both browsers passed. |
| Desktop and high density | 1440×900 and 1920×1080. The 1920×1080 profile used DPR 2. Both browsers passed. |
| Short desktop | 1366×600, 1280×550 and 1024×600, plus live resize to 1280×350 and 125% simulated root scaling at 1024×400. Both browsers passed. |
| Visual comparison and game controls | Full Chrome parity against the read-only reference ran at 11 layouts, including 320×640, 430×932 and 568×320. It also tested desktop keyboard and mobile CDP touch events, both steering modes, touch cancellation, restart, hull loss and return focus. |
| Intro and assets | Gate/landing, focus, viewport coverage and practice boundaries passed the 14-size suite. Separate Chrome phase tests exercised slow network, reduced motion, video and delayed fonts/JavaScript. Chrome and Edge asset tests exercised local media and logos on desktop and mobile. |

The viewport suite exercised accessible button and link names, keyboard activation, dialog heading focus, return focus after closing Doomsday and the practice dialog, and visibility of touch controls. Full Chrome flows covered intro skip/replay, the Doomsday receiver and terminal, native-dialog fallback, timed revelation, keyboard controls and low motion. These are targeted accessibility checks. Screen-reader prompts, full contrast thresholds, browser zoom, physical touch hit targets and dynamic mobile toolbars still need manual checks. The site's frame-denial policy prevents ordinary cross-site embedding. Test any standalone in-app browser separately from an iframe. [Teaser log](testing/evidence/azure-readiness/root/teaser.log) · [Game controls log](testing/evidence/azure-readiness/root/game.log)

**PHYSICAL DEVICE VERIFICATION REQUIRED.** Medium impact until covered. Verify iOS Safari and Android Chrome for video decoding, toolbar/safe-area changes, touch cancellation, orientation, DPR and sustained play. Verify supported WebViews and desktop Firefox separately. Test actual keyboard-only use, VoiceOver/NVDA and zoom manually before release.
