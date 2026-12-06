# Running the school day to day

## Start of a school year
1. **Sessions & Terms:** add the new session (for example 2027/2028) and its three terms. Set the current session and term.
2. **Classes:** make sure each class has its subjects.
3. **Students:** add new students. For returning students use **Change class** to place them in their new class for the new session.
4. **Assignments:** assign each teacher to their classes and subjects.

## Every term
- Teachers plan the **Scheme of Work**, then build lessons and publish or schedule them.
- Use **Student Progress** to see who is falling behind, and download the CSV for records.

## People
- **Forgotten password:** Teachers or Students page > key icon > set a new password, then pass it on privately.
- **Someone leaves:** Deactivate them. Their work is kept and they can no longer sign in.
- **Wrong class:** Students page > Change class.

## Lessons
- Draft, Scheduled, Published and Archived. Students only ever see Published lessons (or Scheduled lessons whose time has come).
- A lesson needs at least one slide before it can be published.
- Archive instead of delete when you may need a lesson again.

## Class chat
- The chat is **off for every class until a teacher or the administrator opens it** (Class Chat > settings).
- Text only: no images, no direct messages. Links, email addresses and phone numbers are always blocked.
- Students appear as "First name + initial". Teachers can read everything, pause the chat, remove messages and mute students.
- Students can report a message. Reports appear in the teacher's Class Chat page.
- Removed messages keep a private copy for staff (a safeguarding record). Old messages can be purged with `select chat_purge_old(30);` in the SQL Editor.
- The administrator sets the blocked words (Class Chat page). Add words that are not acceptable in your school.
- Agree a chat policy with parents and staff before switching it on.

## Notice board, streaks and badges
- **Notice board:** teachers post to the classes they teach. The administrator can post to the whole school or to any class. Notices can be pinned or set to hide after a date. Students see them on their dashboard and on the Notice Board page.
- **Streaks:** a student's streak counts consecutive days (UTC) on which they opened a lesson or submitted an exercise. It is recorded by the database, so it cannot be faked.
- **Badges:** earned automatically from real activity (lessons finished, streak length, active days, exercises). There is no public leaderboard on purpose, so nobody is compared or embarrassed.

## Flashcards
- Teachers build decks (Flashcards in the menu), one deck per class and subject. Paste many cards at once with `front | back` on each line, or copy two columns from a spreadsheet.
- A deck is only visible to students once it is **Published**.
- Students flip each card, then choose "Got it" or "Still learning". Next time they can practise only the cards they still find hard.
- Editing a card keeps students' progress on it. Deleting a card or a deck removes the progress with it.
- Studying flashcards counts towards the daily learning streak.
