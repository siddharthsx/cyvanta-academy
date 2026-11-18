# Cyvanta device-adaptive experience update

## Desktop experience
- Retains the persistent left navigation rail and icon-only collapsed state.
- The desktop collapse preference remains stored independently for desktop use.

## Mobile experience
- Uses a full-width content canvas and a slide-in navigation drawer.
- Drawer restores the complete brand lockup, navigation labels and supporting sidebar elements even if the desktop collapsed preference is saved.
- Adds a dimmed backdrop; tapping the backdrop, selecting a page, or pressing Escape closes the drawer.
- Mobile menu button exposes expanded/collapsed state through ARIA attributes.
- Resizing to desktop closes the mobile drawer and returns to the desktop rail model.
- The drawer width is constrained to the viewport.

## Validation
- Existing SOC scenario, graph, unified-workstation and mobile regression tests pass.
- New device-adaptive navigation test passes.
- Inline JavaScript syntax checks pass.
- No physical-device or Instagram in-app-browser visual test was performed. Deployment preview testing is still required.
