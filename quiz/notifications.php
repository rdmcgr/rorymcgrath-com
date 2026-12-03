<?php
// Notifications are private, server-only events; delivery never changes quiz access.
function queueQuizNotification(string $type, string $key): void {
    global $state;
    if (hash_equals(hash('sha256', 'rorymcgrath@gmail.com'), $key)) return;
    $user = $state['users'][$key];
    $email = $user['email'] ?? null;
    if (!is_string($email) || !filter_var($email, FILTER_VALIDATE_EMAIL)) return;
    if ($type === 'verified' && isset($user['verification_notification_queued_at'])) return;
    $time = $type === 'verified' ? gmdate('c') : $user['submitted_at'];
    $displayTime = (new DateTimeImmutable($time))->setTimezone(new DateTimeZone('America/New_York'))->format('F j, Y, g:i:s A T');
    if ($type === 'verified') {
        $subject = 'ABOUTME.EXE - New verified participant';
        $body = "A participant verified their email for the quiz.\n\nEmail: {$email}\nVerified at: {$displayTime}\n";
        $state['users'][$key]['verification_notification_queued_at'] = $time;
    } else {
        $score = $user['score'];
        $subject = 'ABOUTME.EXE - Quiz submitted - ' . $score['percentage'] . '%';
        $outcome = $user['passed'] ? 'Biography unlocked' : 'Biography remains locked';
        $body = "A participant submitted the quiz.\n\nEmail: {$email}\nScore: {$score['correct']} of {$score['total']} correct ({$score['percentage']}%)\nResult: {$outcome}\nSubmitted at: {$displayTime}\n\nEach multiple-choice answer and each matching pair counts as one point.\n";
    }
    $state['notifications'][] = ['id' => bin2hex(random_bytes(16)), 'subject' => $subject, 'body' => $body, 'next_attempt' => 0];
}

function flushQuizNotifications(): void {
    global $state, $config, $privateDir;
    if (empty($state['notifications'])) return;
    $recipient = $config['notification_recipient'] ?? null;
    $notificationPath = $privateDir . '/notifications-config.php';
    if ($recipient === null && is_readable($notificationPath)) {
        $settings = require $notificationPath;
        $recipient = is_array($settings) ? ($settings['recipient'] ?? null) : null;
    }
    if (!is_string($recipient) || preg_match('/[\r\n]/', $recipient) || !filter_var($recipient, FILTER_VALIDATE_EMAIL)) {
        error_log('Quiz notifications pending: notification recipient is not configured.');
        return;
    }
    $sent = 0;
    $dirty = false;
    foreach ($state['notifications'] as $index => $event) {
        if ($sent >= 5 || $event['next_attempt'] > time()) continue;
        $sent++;
        if ($config['mode'] === 'preview') {
            $record = ['id' => $event['id'], 'to' => $recipient, 'subject' => $event['subject'], 'body' => $event['body']];
            $delivered = file_put_contents($privateDir . '/notifications.jsonl', json_encode($record) . "\n", FILE_APPEND | LOCK_EX) !== false;
        } else {
            $sender = $config['sender'] ?? '';
            $delivered = is_string($sender) && !preg_match('/[\r\n]/', $sender) && filter_var($sender, FILTER_VALIDATE_EMAIL)
                && mail($recipient, $event['subject'], $event['body'], ['From' => '"' . $sender . '" <' . $sender . '>', 'Content-Type' => 'text/plain; charset=UTF-8']);
        }
        if ($delivered) unset($state['notifications'][$index]);
        else {
            $state['notifications'][$index]['next_attempt'] = time() + 60;
            error_log('Quiz notification delivery failed; queued for retry.');
        }
        $dirty = true;
    }
    if ($dirty) {
        $state['notifications'] = array_values($state['notifications']);
        saveState();
    }
}
