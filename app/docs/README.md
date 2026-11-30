# Friedland Buyer Screening: project documents

This folder holds the documents for this app. The `product-interview` skill writes them:

- `product.md`: who the app is for, what the first version (MVP) does, and what it leaves out.
- `architecture.md`: how it is built, plus a log of the decisions made.
- `acceptance.md`: the checks that show each feature works.
- `plan.md`: the slices to build, in order, with a progress log.

The code is in `../frontend` (Next.js) and `../backend` (FastAPI). Run it from the repository root with
`npm run setup`, then `npm run dev`.

## Team rule: merging pull requests (agreed 2026-11-30)

Every pull request adds a row at the end of the same two tables: the progress log in `plan.md` and the log in
`../../AI-USAGE.md`. As soon as one pull request is merged, every other open one conflicts on those rows. To
avoid it:

1. **Add your tracking rows last.** Write the `plan.md` and `AI-USAGE.md` rows in the last commit of the
   pull request, just before it is merged, not while you work.
2. **Bring `main` into your branch just before merging**, then push:
   ```bash
   git fetch origin
   git merge origin/main
   npm run verify
   git push
   ```
   Merge, do not rebase (rebasing rewrites commits that are already on GitHub).
3. **A conflict in `plan.md` or `AI-USAGE.md`: keep every row.** First the rows already on `main`, then yours,
   in the same table. Never delete a teammate's row. Then commit, run `npm run verify` and push.
4. **Merge only when `verify` is green on the updated branch** and a teammate has approved.
