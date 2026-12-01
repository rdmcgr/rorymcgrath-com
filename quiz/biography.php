<?php
require __DIR__ . '/common.php';
$user = currentUser();
if (!$user || ($user['passed'] ?? false) !== true) {
    header('Location: ../#quiz', true, 303);
    exit;
}
flock($lock, LOCK_UN);
fclose($lock);
session_write_close();
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Biography | Rory McGrath</title>
  <link rel="icon" type="image/png" href="../images/favicon-32.png?v=20261120.2">
  <link rel="stylesheet" href="../styles.css?v=20261201.12">
</head>
<body>
  <main class="site">
    <nav class="bio-nav" aria-label="Return to homepage"><a class="quiz-button" href="../#quiz">Back to the homepage</a></nav>
    <article class="window">
      <div class="title-bar"><span>BIOGRAPHY.EXE</span><span aria-hidden="true">_ □ ×</span></div>
      <div class="books-content quiz-content bio-content">
        <p class="kicker">ACCESS GRANTED</p>
        <h1>A little<br>more about me<span class="cursor" aria-hidden="true">_</span></h1>
        <p class="bio-intro">You made it through the quiz. Here’s the longer story.</p>
        <p class="quiz-placeholder">Placeholder biography — the real story is coming soon.</p>
        <section><h2>The early chapters</h2><p>[Biography placeholder: share where you grew up, the people and places that shaped you, and a few memories from the early years.]</p></section>
        <section><h2>Work &amp; side quests</h2><p>[Biography placeholder: describe your path through work, the projects you care about, and what keeps you curious.]</p></section>
        <section><h2>Outside the everyday</h2><p>[Biography placeholder: add stories about travel, books, football, favorite traditions, and the things you make time for.]</p></section>
        <section><h2>The next chapter</h2><p>[Biography placeholder: write about what you’re looking forward to and the adventures still on your list.]</p></section>
      </div>
    </article>
    <footer class="copyright">&copy; <?= date('Y') ?> Rory McGrath.</footer>
  </main>
</body>
</html>
