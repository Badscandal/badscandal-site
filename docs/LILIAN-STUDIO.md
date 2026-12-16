# Lilian’s Studio

The site serves the unlinked /lily/ directory directly. Keep it out of site navigation. Search exclusion is a request to crawlers. It does not restrict access. Use only material fit for the public repository. There are no live operations, connected AI requests, embedded keys or tracking tags in these lessons.

## Editing the course

- lily/lessons.js contains paired English and Brazilian Portuguese blocks. Preserve lesson IDs because they connect bookmarks, local progress and team comments. Within each block, keep the heading and objective, three titled steps, practice prompt, evidence and question in that order. The first choice in source is correct. The interface varies its position.
- lily/app.js contains the lesson player, recovery of progress and links to the current lesson through the URL hash. lily/labs.js contains the exercises. lily/guide.js provides the glossary, external sources, private notebook and team feedback. lily/movies.js stores the transcripts and durations. Update the Markdown coach guide whenever lesson text changes.
- To add a chapter without resetting Chapter 1 progress, give the next chapter its own lesson file, chapter key, routes, menu groups, coaching guide and feedback prefix. Keep the existing IDs and storage key in this chapter. Link chapter pages to one another inside the unlisted course.
- The media folder includes six narrated examples per language, a loop and editable practice files. Commit the small Orbit-MCP.zip explicitly. The site normally ignores ZIP files.

## Discussion

The front end contacts the same-origin feedback function only when the notebook opens on the HTTPS course. The function uses the existing HQ session and admin role. Signed-out visitors can study, keep local comments and export a notebook. Local comments are never silently sent to the server. A new comment submitted to the team is visible to HQ admins. The newest 60 are shown per lesson. Previews use separate deploy storage.

## Checks for a preview

- Verify an unauthenticated visitor can use the lesson tabs and cannot access team comments. Verify the approved admin logins can see the same synthetic discussion in an isolated preview. Confirm the current release still uses the expected HQ auth adapter.
- Check keyboard navigation, narrow screens, video playback, file downloads, language switching, practice activities, progress export and import. Verify the real HQ link requires its own normal credentials. Never test with an actual booking or post.
- Project sources include the official documentation linked from Resources, the current release handover and the team’s editing studies. Recheck model listings, account permissions and visible HQ navigation at each content update.
