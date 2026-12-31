# RoryMcGrath.com Root Site

This project is a clean scaffold for the root website at `rorymcgrath.com`.

## Deployment target

GitHub Actions deploys this project to:

- `public_html/`

That target is intentionally different from The League project, which deploys to:

- `public_html/hosted/the-league/`

## Files

- `index.html` - starter homepage
- `styles.css` - visual system for the scaffold
- `app.js` - lightweight JS entry point
- `.github/workflows/deploy.yml` - Bluehost deployment workflow

## Updating Books on My Shelves

Run the import with Python 3.8 or later and the complete CSV, including the
existing books and any additions. After adding books, sort all CSV rows by title,
then category, then subcategory. The importer uses the same order for the site.

```sh
python3 .github/scripts/import-bookshelf.py /path/to/bookshelf.csv
```

The importer accepts UTF-8 and MacRoman CSVs with `Title` and `Author` columns.
`Category` and `Sub Category` are optional. It regenerates
`bookshelf/catalog.json` using the saved cover choices. Books without a cover
choice get a placeholder. The original CSV can stay in Google Drive.

To add or replace approved covers, pass an export from the cover review.

```sh
python3 .github/scripts/import-bookshelf.py /path/to/bookshelf.csv --covers /path/to/bookshelf-selected-covers.json
```

This updates `.github/bookshelf-covers.json` by title and author and keeps earlier
cover choices. The Bluehost workflow excludes `.github/` from deployment.
Commit the updated catalog and any cover-registry changes. Preview the tab at
`/#books` from a local HTTP server before merging to `main`.

## Borrowing requests

The book-details dialog sends requests to `bookshelf/borrow.php`. The endpoint
checks the book against the current catalog, so future CSV imports update the
list of books that can be requested.

Set the `BOOKSHELF_BORROW_RECIPIENT` repository Actions secret to configure the
notification recipient on the next deployment. The deploy workflow writes the
configuration directly on Bluehost, using `bookshelf@rorymcgrath.com` as the
sender. To manage the configuration manually, leave the secret unset.

Keep the configuration in a private, writable `bookshelf-private` directory
beside `public_html` on Bluehost. Create `borrow-config.php` there using the
following format and set the real recipient and a sender authorized by the host.

```php
<?php
return [
    'mode' => 'email',
    'recipient' => 'recipient@example.test',
    'sender' => 'sender@example.test',
];
```

The endpoint uses PHP's mail transport and sets Reply-To to the visitor's email.
Verify delivery to the intended inbox before announcing the feature.

For local testing, create a private config outside the served checkout that
returns `['mode' => 'preview']`. Point `BOOKSHELF_BORROW_CONFIG` to it and run
`php -S 127.0.0.1:8766` from the checkout. The endpoint saves test requests in
`borrow-inbox.jsonl` beside the private configuration.

## Contact notes

The footer contact dialog sends JSON requests to `contact/send.php`. Its private
configuration is kept outside the served checkout at `contact-private/contact-config.php`.
The deployment creates it from the existing `BOOKSHELF_BORROW_RECIPIENT` GitHub
secret, so the recipient address is never committed or exposed in the site.

Contact notes are limited to five messages per server-observed IP address per
24-hour period, with a 25-message site-wide daily limit. For local preview,
point `CONTACT_FORM_CONFIG` to a config returning `['mode' => 'preview']`.

## Before first deployment

1. Create a separate GitHub repository for this folder.
2. Add the `BLUEHOST_SSH_KEY` secret in GitHub.
3. Verify the root site should deploy to `public_html/`.

## Know Me? quiz and protected biography

The Questions I’ve Cooked Up homepage tab (`/#quiz`) uses `quiz/api.php` for email verification
and a single server-graded submission per normalized email address. Passing
requires every multiple-choice answer and every matching pair to be correct.
Visitors receive only an access result, with no score or answer feedback.
Incomplete submissions do not consume an attempt. A verified session lasts up
to 24 hours; successful visitors can verify their email again to regain access.

`quiz/biography.php` checks the stored passing result on every request before
rendering any biography text. It redirects unauthorized visitors to `/#quiz`
and sends no-store/noindex headers. Keep biography content in this PHP page;
do not copy it into public HTML, JavaScript, or static assets.

Edit dummy questions and server-only answer keys in `quiz/questions.php`, and
replace the placeholder sections in `quiz/biography.php` when ready. Existing
attempts remain consumed when questions change. During dummy-content testing,
use test email addresses; before launch, back up and clear private `state.json`
if you want all testers to have a fresh attempt at the real questions. Records
use email hashes as keys and retain email addresses privately for owner notifications. The quiz is one attempt per email,
not one attempt per person.

Deployment creates `~/quiz-private/config.php` outside `public_html` if it does
not exist, with PHP mail delivery using `contact@rorymcgrath.com`. Existing
configuration and attempt records are preserved. Confirm receipt of a real code
after deployment, as PHP mail acceptance does not guarantee inbox delivery.
Codes expire after 10 minutes, allow five guesses, and can be requested once a
minute, five times per email/day, 20 times per IP/day, and 100 times site-wide/day.
Persistent attempt/code/rate records use a locked, atomically replaced private
JSON file, appropriate for this small personal site. Keep that directory private
and include it in server backups. Failed attempts remain locked on re-verification.

To preview with PHP installed, create a config **outside the served checkout**:

```php
<?php return ['mode' => 'preview'];
```

Run `QUIZ_CONFIG=/absolute/private/path/config.php php -S 127.0.0.1:8766`
from the checkout and open `http://127.0.0.1:8766/#quiz`. Preview codes are written
to `codes.jsonl` next to that private config, never returned to the browser.
The dummy answers are **Go for a hike**, **Coffee**, and **Travel → A map,
Reading → A good book, Football → A favorite team**.

Run `python3 .github/scripts/test-quiz.py` for isolated server integration tests
(requires PHP). Deployment runs these tests before any remote changes.

The verified address `rorymcgrath@gmail.com` is allowed unlimited quiz attempts.
Its result screen offers **Retake the quiz** after passing or failing. Retaking
resets its latest result, so biography access again requires a perfect submission.
All other emails remain limited to one submission. Email verification and code
request limits still apply to this address.

## Desktop navigation

The Explorer navigation uses original pixel-style inline SVG icons and filename
captions: TOUCHGRASS.EXE, SIDEQUESTS.EXE, BOOKSHELF.EXE, and MP3PLAYER.EXE. ABOUTME.EXE is hidden while the quiz is being built.
`navigation.css` supplies the Windows 95 colors, bevels, selection states, and
responsive two-by-two layout. The existing tab IDs, descriptive accessible
labels, keyboard controls, and section links are preserved.

## Quiz participant and score notifications

`quiz/notifications.php` sends owner-only emails after successful verification
(once per participant) and after a valid quiz submission. Each multiple-choice
answer and each matching pair is one point. The notification contains the verified
email, correct/total points, percentage, unlock result, and Eastern timestamp.
Scores stay in private storage and notification emails; API responses expose no
score or answer feedback. The owner address `rorymcgrath@gmail.com` is excluded
from both notifications while keeping its unlimited-attempt exception.

Deployment creates `~/quiz-private/notifications-config.php` if missing:

```php
<?php return ['recipient' => 'rorymcgrath@gmail.com'];
```

The existing private quiz sender is used, with an explicit display name matching
the sender email. Existing config files are preserved. Preview tests can instead
set `notification_recipient` in their private preview config; messages are then
captured in `notifications.jsonl`, never sent. Native email mode uses PHP mail.
Transport failures leave private queued notifications for retry on subsequent quiz
API requests, with a 60-second backoff; they do not invalidate a verified session
or quiz result. Mail acceptance does not guarantee inbox delivery.

Notifications apply going forward. Older records retained only an email hash, so
a previously verified session needs to verify again before its address is available
for notifications. Historical scores cannot be reconstructed from pass/fail flags.

## Favorite albums

The Music desktop shortcut opens `/#music`. Edit `music/catalog.json` to add
favorites. The collection currently contains 100 selections, with original release
years, genre tags, cover artwork, and source URLs. Genre tags are editorial
browsing categories; some artwork sources are remastered editions.
Each entry in `albums` has this shape:

```json
{
  "title": "Album title",
  "artist": "Artist name",
  "year": 2000,
  "genres": ["Rock", "Alternative"],
  "cover": "https://example.com/album-cover.jpg"
}
```

Use the original release year and a square cover image. Cover is optional;
a text sleeve remains visible if the image is missing or fails to load. Local
cover paths start with `./` and are relative to the homepage (for example,
`./music/covers/album.jpg`). Release-year options come from the catalog. The genre dropdown uses four broad
groups defined in `music/music.js`: Hip Hop, Rock/Pop, Metal/Heavy Metal, and
Punk/Hardcore Punk. An album can match multiple groups. The detailed `genres`
labels still appear under its cover; when adding a new genre label, include it
in the appropriate group mapping.
Search, genre, and year combine; sorting supports artist, album, and release year.
The default order is release year, oldest first; clearing filters restores it.
`images/napster.svg` is a local Napster-inspired cat/headphones illustration.

The collection shortcuts use an optional `favoriteCollection` field on albums:
`"mainstream"` or `"underground"`. Each top-ten button becomes available when
exactly ten records are assigned to it. Both groups contain the owner's ten selected records.
Clicking a shortcut clears search, genre, and year so all ten picks appear;
Clear filters returns to All albums and oldest-first sorting.
