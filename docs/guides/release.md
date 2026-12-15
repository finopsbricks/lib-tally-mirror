# Release a Version by Tag

Apps take this package by git tag, not from a registry.

1. Commit on `main`.
2. Update `CHANGELOG.md` and `version` in `package.json`.
3. Tag `vX.Y.Z` and push the tag.
4. Each app moves to the new tag in its `package.json`.
