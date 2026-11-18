# Mobile first-paint layout shift fix

## Root cause found
The previous UI refinements had appended seven `<style>` blocks after the document's closing `</html>` tag. This meant the browser encountered layout rules outside the document head, after the original page structure and styles. The browser could paint the initial layout before applying these late rules, causing a visible horizontal adjustment.

The source also retained desktop sidebar offset/transition rules. A mobile first-paint guard is now applied before the browser paints the page.

## Changes
- Moved all seven late stylesheet blocks into the document `<head>`, preserving their original cascade order.
- Removed all content after the closing `</html>` element.
- Added a mobile first-paint guard to constrain document, shell and main-area widths to the viewport.
- On mobile, explicitly neutralised desktop main-area offsets and transitions so the content does not animate from a desktop sidebar position.
- Preserved the mobile sidebar drawer's own transform animation.

## Validation
- Nine Node regression suites passed.
- Both inline JavaScript blocks passed `node --check`.
- The regression suite verifies no styles remain after `</html>` and the mobile first-paint guard is in the head.
- ZIP integrity passed.
- No real iPhone or deployed Cloudflare preview test was available in this run.
