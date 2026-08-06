# Project Agent Guidelines

## Language requirement

- Write all production code, tests, scripts, and configuration code in TypeScript only.
- Use `.ts` or `.tsx` files; do not create or add JavaScript files.
- Exception: build tool config files such as `babel.config.js`, `metro.config.js`, and `tailwind.config.js` must stay as CommonJS `.js`, because Babel, Metro, and Tailwind load them that way.

## Feature-oriented implementation

- Organize new code by feature or domain. Keep the files, components, services, tests, and documentation for one feature together when the project structure allows it.
- Give each feature a clear responsibility and avoid mixing unrelated behavior into the same module.
- Prefer adding a self-contained feature module over placing new behavior in a generic shared area.

## Preserve existing work

- Treat existing code as owned work. Do not modify, reformat, rename, move, or delete it unless the task explicitly requires that change.
- Implement new behavior through new files, modules, components, or extension points whenever possible.
- If an existing file must change to connect a new feature, keep the change minimal and limited to the integration boundary.
- Do not make opportunistic refactors or style-only edits in code you did not create.
- Clearly report any unavoidable changes to existing code and why they were necessary.

## Push reporting

- Whenever pushing to a remote repository, report exactly what was added, changed, and deleted in that push.
- Group the report by feature or purpose and name the affected files.
- State explicitly when there were no deletions.
