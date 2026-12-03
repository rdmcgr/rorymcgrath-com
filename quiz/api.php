<?php
require __DIR__ . '/common.php';
require __DIR__ . '/notifications.php';
flushQuizNotifications();
$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'GET') {
    $_SESSION['csrf'] = $_SESSION['csrf'] ?? bin2hex(random_bytes(32));
    $user = currentUser();
    $body = ['csrf' => $_SESSION['csrf'], 'stage' => !$user ? 'email' : (isset($user['passed']) ? ($user['passed'] ? 'passed' : 'used') : 'quiz')];
    $body['can_retry'] = canRetryQuiz();
    if ($body['stage'] === 'quiz') {
        $body['questions'] = array_map(static function ($question) { unset($question['answer']); return $question; }, require __DIR__ . '/questions.php');
    }
    reply(200, $body);
}
if ($method !== 'POST') { header('Allow: GET, POST'); reply(405, ['message' => 'Method not allowed.']); }
if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') reply(415, ['message' => 'JSON required.']);
$raw = file_get_contents('php://input', false, null, 0, 16385);
if ($raw === false || strlen($raw) > 16384) reply(413, ['message' => 'Request too large.']);
$input = json_decode($raw, true);
if (!is_array($input) || !isset($_SESSION['csrf']) || !is_string($input['csrf'] ?? null) || !hash_equals($_SESSION['csrf'], $input['csrf'])) reply(403, ['message' => 'Please refresh the page and try again.']);
$action = $input['action'] ?? '';
$now = time();
if ($action === 'send') {
    $email = is_string($input['email'] ?? null) ? strtolower(trim($input['email'])) : '';
    if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) reply(422, ['message' => 'Enter a valid email address.']);
    $key = hash('sha256', $email);
    $ip = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? '');
    $state['mail'] = array_values(array_filter($state['mail'], static function ($entry) use ($now) { return $entry['time'] > $now - 86400; }));
    $recent = array_filter($state['mail'], static function ($entry) use ($key, $now) { return $entry['key'] === $key && $entry['time'] > $now - 60; });
    $byEmail = array_filter($state['mail'], static function ($entry) use ($key) { return $entry['key'] === $key; });
    $byIp = array_filter($state['mail'], static function ($entry) use ($ip) { return $entry['ip'] === $ip; });
    if ($recent || count($byEmail) >= 5 || count($byIp) >= 20 || count($state['mail']) >= 100) reply(429, ['message' => 'Too many code requests. Please try again later.']);
    $code = (string) random_int(100000, 999999);
    $user = $state['users'][$key] ?? [];
    $user['email'] = $email;
    $user['code_hash'] = password_hash($code, PASSWORD_DEFAULT);
    $user['expires'] = $now + 600;
    $user['guesses'] = 0;
    $state['users'][$key] = $user;
    $state['mail'][] = ['key' => $key, 'ip' => $ip, 'time' => $now];
    saveState();
    $_SESSION['pending_key'] = $key;
    unset($_SESSION['email_key'], $_SESSION['verified_until']);
    if ($config['mode'] === 'preview') {
        if (file_put_contents($privateDir . '/codes.jsonl', json_encode(['email' => $email, 'code' => $code]) . "\n", FILE_APPEND | LOCK_EX) === false) unavailable();
    } else {
        $sender = $config['sender'] ?? '';
        if (!is_string($sender) || preg_match('/[\r\n]/', $sender) || !filter_var($sender, FILTER_VALIDATE_EMAIL)) unavailable();
        if (!mail($email, 'Your RoryMcGrath.com quiz code', "Your code is: {$code}\n\nIt expires in 10 minutes. If you did not request this, ignore this email.", ['From' => '"' . $sender . '" <' . $sender . '>', 'Content-Type' => 'text/plain; charset=UTF-8'])) unavailable();
    }
    reply(200, ['ok' => true]);
}
if ($action === 'verify') {
    $key = $_SESSION['pending_key'] ?? '';
    $user = $state['users'][$key] ?? [];
    $code = is_string($input['code'] ?? null) ? $input['code'] : '';
    if (($user['expires'] ?? 0) <= $now || ($user['guesses'] ?? 5) >= 5) reply(422, ['message' => 'Request a new code and try again.']);
    $state['users'][$key]['guesses']++;
    $valid = preg_match('/^\d{6}$/D', $code) && password_verify($code, $user['code_hash']);
    if ($valid) unset($state['users'][$key]['code_hash'], $state['users'][$key]['expires']);
    saveState();
    if (!$valid) reply(422, ['message' => 'That code could not be verified. Please try again.']);
    session_regenerate_id(true);
    $_SESSION['email_key'] = $key;
    $_SESSION['verified_until'] = $now + 86400;
    unset($_SESSION['pending_key']);
    queueQuizNotification('verified', $key);
    saveState();
    flushQuizNotifications();
    reply(200, ['ok' => true]);
}
if ($action === 'retake') {
    if (!canRetryQuiz()) reply(403, ['message' => 'Another attempt is not available for this email.']);
    $key = $_SESSION['email_key'];
    unset($state['users'][$key]['passed'], $state['users'][$key]['submitted_at']);
    saveState();
    reply(200, ['ok' => true]);
}
if ($action === 'submit') {
    $user = currentUser();
    if (!$user) reply(401, ['message' => 'Verify your email to continue.']);
    if (isset($user['passed']) && !canRetryQuiz()) reply(409, ['message' => 'This email has already submitted its attempt.']);
    $answers = $input['answers'] ?? null;
    if (!is_array($answers)) reply(422, ['message' => 'Please answer every question.']);
    $correct = 0;
    $total = 0;
    foreach (require __DIR__ . '/questions.php' as $question) {
        $answer = $answers[$question['id']] ?? null;
        if ($question['type'] === 'choice') {
            if (!is_string($answer) || !isset($question['options'][$answer])) reply(422, ['message' => 'Please answer every question.']);
            $total++;
            if ($answer === $question['answer']) $correct++;
        } else {
            if (!is_array($answer)) reply(422, ['message' => 'Please complete every match.']);
            foreach ($question['items'] as $id => $_) {
                if (!is_string($answer[$id] ?? null) || !isset($question['options'][$answer[$id]])) reply(422, ['message' => 'Please complete every match.']);
                $total++;
                if ($answer[$id] === $question['answer'][$id]) $correct++;
            }
        }
    }
    $key = $_SESSION['email_key'];
    $state['users'][$key]['passed'] = $total > 0 && $correct === $total;
    $state['users'][$key]['score'] = ['correct' => $correct, 'total' => $total, 'percentage' => $total > 0 ? round(100 * $correct / $total, 1) : 0];
    $state['users'][$key]['submitted_at'] = gmdate('c');
    queueQuizNotification('submitted', $key);
    saveState();
    flushQuizNotifications();
    reply(200, ['ok' => true]);
}
reply(400, ['message' => 'Unknown action.']);
