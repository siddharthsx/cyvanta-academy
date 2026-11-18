# Cyvanta responsive UI refinement — latest upload (12)

## Source of truth
This release was built directly on `cyvanta-academy-main(12).zip`. Existing backend functions, migrations, SOC scenario engine, SOAR workflow, lesson content, authentication and payment files were retained.

## Source audit findings
- Learning module cards inherited wrapping rules that could move progress/lock controls onto separate lines.
- Lesson rows were rendered without a stable lesson-specific class and had inline margins that fought responsive spacing.
- Desktop learning content used inconsistent width boundaries across the module list, purchase panel and lesson detail panel.
- The lesson body had a narrower content constraint than its parent panel.
- Pricing, statistics and lesson cards used inconsistent spacing and typography rules.

## Implemented changes
- Added a scoped responsive design system for the learning page and shared page frame.
- Desktop: aligned module list and premium offer in a two-column grid, with consistent page boundaries and card dimensions.
- Tablet: stacked the purchase offer below the learning path and used a two-column module list where screen width permits.
- Mobile: compact single-row module cards; lesson number, title/description and arrow remain aligned without flex wrapping.
- Kept the module list before the pricing offer on mobile so the learning journey is not interrupted by the sales panel.
- Removed inline lesson-row margins and added a stable `lesson-item` class to rendered lesson markup.
- Let the lesson panel use its available width.
- Added keyboard focus-visible styling and reduced-motion handling.
- Kept changes scoped to `#page-learning` where possible; no course, payment, authentication or SOC logic was intentionally changed.

## Validation
- Seven Node regression suites passed, including the new responsive layout suite.
- Both inline JavaScript blocks passed `node --check`.
- Original latest-upload files were preserved except `index.html`; two audit/test files were added.
- ZIP integrity passed.
- A headless browser visual check could not be run because the environment has no installed Chromium binary. No claim of physical-device or deployed-site visual QA is made.
