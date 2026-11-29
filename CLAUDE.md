## Git commits
- Format: a short title line, a blank line, then a list of changes, each starting with "- ".
- Write in present tense ("Add login check", not "Added login check").
- Keep it brief: no paragraphs, no explanation of reasoning.

Example:
Fix session timeout handling

- Add expiry check to auth middleware
- Remove unused token cache
- Update timeout tests

## Branches
- Never create a new branch unless I explicitly ask.
- Commit and push to the branch that is currently checked out.
- If I name a branch, use exactly that name.