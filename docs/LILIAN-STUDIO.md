# Lilian’s Studio

The site serves the unlinked /lily/ directory directly. Keep it out of site navigation. Search exclusion is a request to crawlers. It does not restrict access. Use only material fit for the public repository. There are no live operations, connected AI requests, embedded keys or tracking tags in these lessons.

## Editing the course

- lily/lessons.js contains paired English and Brazilian Portuguese blocks. Preserve lesson IDs because they connect bookmarks, local progress and team comments. Within each block, keep the heading and objective, three titled steps, practice prompt, evidence and question in that order. The first choice in source is correct. The interface varies its position.
- lily/app.js contains the lesson player, recovery of progress and links to the current lesson through the URL hash. lily/labs.js contains the exercises. lily/guide.js provides the glossary, external sources, private notebook and team feedback. lily/movies.js stores the transcripts and durations. Update the Markdown coach guide whenever lesson text changes.
- To add a chapter without resetting Chapter 1 progress, give the next chapter its own lesson file, chapter key, routes, menu groups, coaching guide and feedback prefix. Keep the existing IDs and storage key in this chapter. Link chapter pages to one another inside the unlisted course.
- The media folder includes six narrated examples per language, a loop and editable practice files. studio.js includes the challenge, Mac help, agent practice, journal fields and final project. The creative edition stores progress separately and can import earlier notes.

## Discussion

The front end contacts the same-origin feedback function only when the notebook opens on the HTTPS course. The function uses the existing HQ session and admin role. Signed-out visitors can study, keep local comments and export a notebook. Local comments are never silently sent to the server. A new comment submitted to the team is visible to HQ admins. The newest 60 are shown per lesson. Previews use separate deploy storage.

## Checks for a preview

- Verify an unauthenticated visitor can use the lesson tabs and cannot access team comments. Verify the approved admin logins can see the same synthetic discussion in an isolated preview. Confirm the current release still uses the expected HQ auth adapter.
- Check keyboard navigation, narrow screens, video playback, file downloads, language switching, practice activities, progress export and import. Verify the real HQ link requires its own normal credentials. Never test with an actual booking or post.
- Project sources include the official documentation linked from Resources, the current release handover and the team’s editing studies. Recheck model listings, account permissions and visible HQ navigation at each content update.

## 33-lesson release

The first visit checks for the earlier local key bs-lily-1 if bs-lily-creative-2 is absent. It leaves the old record intact and carries over completions with a review flag, notes, evidence and local comments. The former terminal, mcp and jsx lessons map to finder, lookup and title. Prior quiz answers do not count for new challenges. Notes imports use the same mapping. Progress backups include reflections. The CSV report omits free text.

The academy.js module supplies setup exercises, reference links and the progress panel. Keep each pt-NN.mp3 aligned with the lesson order. All Portuguese video narration and lesson introductions use Brian from elevenlabs.io for non-commercial study. Replace these recordings before commercial use. English video tracks remain unchanged.

## Farm practical

The five stages run alongside the 33 narrated lessons. Open the sidebar or the lesson 29 card. The site gives directions and prepares a brief. It never uses an AI API, connects to VNC, uploads a screenshot, stores the reference URL automatically or submits an edit. Learners copy the brief to the existing conversation themselves. Only approved team members should perform real steps. The lesson page remains unlisted and public. Keep credentials, actual addresses, private images and keys out of this project.

Test both languages with farm.js loaded before app.js. Check the movie and anime brief choices, completion counters, notebook export and JSON restore. Use the existing creative progress key. A missing farm record is valid. Quiz responses plus learner confirmation are self-reported. Keep the two progress totals separate.
