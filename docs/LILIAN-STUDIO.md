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

## Content creation and Run the Farm

The sidebar, progress panel and lesson 29 expose both practicals in English and Brazilian Portuguese. Use `/lily/#creator` to start the five creator steps or `/lily/#creator/4` to compare frames and draft a brief. Use `/lily/#farm` for six operations steps and `/lily/#farm/5` for the practice calendar. The screen names match the English controls. The 33 lesson IDs and their audio order stay unchanged.

Keep the five creator stages under the existing `farm` progress key. The new `operations` key has an independent cursor, answers and notes. Both use the same local notebook and exports. A missing key is valid. Test a backup from before this change. Completion means the learner answered a question and made a practice note. It cannot verify a live action.

Keep operations.js and farm.js before app.js. The aspect examples reuse one illustration at three frame sizes. The movie brief always uses native 9:16. Changing an edited brief requires confirmation. The reference stays in the creator chat. The Drive instructions use folder names only. Do not embed private links, credentials, device IDs or real account data. Check the [iPhone download steps](https://support.google.com/drive/answer/2423534?co=GENIE.Platform%3DiOS&hl=en), [computer trust prompt](https://support.apple.com/en-us/109054) and [Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device) when the devices change.

The Calendar exercise uses invented pairs and a local date and time. It does not send files, call HQ, connect to a phone or publish anything. Keep the lesson aligned with canCompose and calMay in js/hq-edits.js and the calendar routes in netlify/functions/edits.mjs. Test correct and incorrect destinations and check that changing a field clears the previous result. Update both languages and the downloadable coaching guide when steps change.

## Final assignment

The unlisted `/lily/#survivors` assignment follows both practicals. The student directs an original Anime Edit, checks the approved master on a phone, then makes one real booking in signed-in HQ and shows the saved entry privately. The six checks and review note are local and exportable. They can indicate readiness for review only. The course never verifies an account, opens an upload or schedules a post.

In HQ, the owner can grant or remove scheduling in People. New post accepts the scheduler’s own paired uploads. Choose from Ready resumes eligible drafts with verified uploader IDs. Older files without that identity need owner review. Never re-upload to work around a missing draft or switch destinations on an access warning.
