# Public photography maintenance

- Public photography checks run on pull requests and relevant main pushes. They validate canonical URLs, indexability, local archive links, photo image paths and sitemap coverage. They do not check emergency operations, external social logins, or staff pages.
- Every check generates a sitemap candidate artifact. New share pages listed in photo-catalog.json are automatically included in the candidate. Run `python3 scripts/public_site.py --write` before committing catalog changes to publish the updated sitemap. Existing static public pages are explicitly listed in the script; add new public gallery/guide pages there when appropriate. This does not silently modify main or trigger another deployment.
- IndexNow submits changed, eligible public pages only after verifying the live key and matching deployed HTML. Manual workflow dispatch submits the current public archive; do not run repeatedly without meaningful changes. A successful submission is not a guarantee of indexing. Deleted pages and external sites are not submitted by this implementation.
- The weekly recovery snapshot is unchanged. All workflows use GitHub Actions. Check Actions for errors; a failed check does not block a direct push or the existing Pages deployment unless branch protection is separately configured.
- No API credentials or private data are required. The IndexNow text file is the public ownership-verification token, not a login credential.

## Review and release workflow

1. Use a feature branch and pull request for public website updates. Wait for Public photography checks / validate to pass; review the photo optimization artifact, if present.
2. The photo optimization workflow runs on public archive changes and can be dispatched manually. It generates smaller WebP derivatives and a binary patch containing proposed public HTML, catalog, and sitemap changes. Originals are retained. Apply the reviewed patch on a feature branch (from the matching commit) using git apply --check followed by git apply; review and commit before merge. The workflow does not publish or push generated files by itself.
3. Automatic website release notes produces a Markdown artifact and Actions summary for pull requests and main changes. The public changelog remains editorially reviewed; summaries do not publish private commit messages or claim live deployment.
4. Published website verification checks public archive HTTP responses, image URLs, sitemap and branded 404 daily and on successful Pages workflow completion when GitHub emits that event. It is a post-deployment check, not an enforcement gate.
5. For mandatory pre-merge enforcement, a repository administrator must configure a main branch rule requiring pull requests and the validate status check. This change does not alter permissions or GitHub Pages settings. Direct pushes are not blocked by these workflows alone.
6. Use the README dashboard to review Actions results. The initial check badges may be unknown until each workflow runs.

## Community archive

- Photo submission inquiries open the user's own email app. No website upload, public queue, database or automatic publication. Review rights, safe provenance, privacy, metadata, captions and credit before adding anything to the public catalog. For young contributors, a parent or guardian handles correspondence and submissions.
- Spotlight pages are manually reviewed. Add a source-linked page, add its entry to department-spotlights.json and the archive index, and register it in public_site.py. Run public_site.py --write and check_community_archive.py. Never imply an affiliation or use operational incident data.
- Public SEO and privacy checks now run weekly as well as on pushes and pull requests, validating spotlight links and the submission flow; no write permission or automatic publishing is added.
