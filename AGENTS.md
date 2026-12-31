# GYM-CELL deployment workflow

- Before every edit, sync the current GitHub `main` branch. Compare it with the current live production source and reconcile any newer live-only changes and assets before deploying. Never overwrite concurrent work or deploy a stale snapshot.
- Keep the requested scope. Preserve the My Trainer weekly day navigator, beginner/other level plans and all original 3D exercise clips, along with unrelated app features.
- Commit the complete reconciled source to GitHub first. Use the current verified GitHub main commit for Vercel production deployments. Do not deploy production from an unsynced local CLI workspace. Do not enable automatic Git deployment or change deployment settings without the owner’s authorization.
- If another session has deployed while you work, stop, review that deployment and reconcile changes before publishing.
- Keep changed asset version references in index.html and service-worker CORE synchronized; advance the service-worker cache version when required.
- After production deployment, verify the public domain, exact release, My Trainer day navigation and video playback, plus affected existing features. Keep the previous known-good deployment available for rollback; only roll back when asked or approved by the owner.
