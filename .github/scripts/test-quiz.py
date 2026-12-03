"""Integration checks using PHP's local server and private preview mail."""
import http.cookiejar
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

class Browser:
    def __init__(self, base):
        self.base = base
        self.client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()), NoRedirect())
        self.csrf = None

    def call(self, path='/quiz/api.php', payload=None):
        request = urllib.request.Request(self.base + path, data=None if payload is None else json.dumps(payload).encode(), headers={} if payload is None else {'Content-Type': 'application/json'})
        try:
            response = self.client.open(request)
        except urllib.error.HTTPError as error:
            response = error
        body = response.read().decode()
        return response.code, body, response.headers

    def state(self):
        code, body, _ = self.call()
        assert code == 200, body
        data = json.loads(body)
        self.csrf = data['csrf']
        return data

    def post(self, action, **fields):
        return self.call(payload={'action': action, 'csrf': self.csrf, **fields})

    def verify(self, email, private):
        self.state()
        assert self.post('send', email=email)[0] == 200
        delivery = json.loads((private / 'codes.jsonl').read_text().splitlines()[-1])
        assert delivery['email'] == email.lower().strip()
        assert self.post('verify', code=delivery['code'])[0] == 200


def main():
    php = shutil.which('php')
    if not php:
        raise SystemExit('PHP is required to run quiz integration checks.')
    with tempfile.TemporaryDirectory(prefix='rory-quiz-') as temp:
        private = Path(temp)
        config = private / 'config.php'
        config.write_text("<?php return ['mode' => 'preview', 'notification_recipient' => 'owner@example.test'];\n")
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        base = f'http://127.0.0.1:{port}'
        log = open(private / 'server.log', 'w+')
        process = subprocess.Popen([php, '-S', f'127.0.0.1:{port}', '-t', str(ROOT)], env={**os.environ, 'QUIZ_CONFIG': str(config)}, stdout=log, stderr=log)
        try:
            for _ in range(100):
                try:
                    with socket.create_connection(('127.0.0.1', port), timeout=.1):
                        break
                except OSError:
                    time.sleep(.05)
            anonymous = Browser(base)
            assert anonymous.state()['stage'] == 'email'
            assert anonymous.call('/quiz/biography.php')[0] == 303
            assert 'early chapters' not in anonymous.call('/quiz/biography.php')[1]
            assert anonymous.post('submit', answers={})[0] == 401
            assert anonymous.call(payload={'action': 'send', 'email': 'a@example.test', 'csrf': 'wrong'})[0] == 403
            assert anonymous.post('send', email='invalid')[0] == 422
            assert anonymous.post('send', email='rory-pass@example.test')[0] == 200
            assert anonymous.post('send', email='rory-pass@example.test')[0] == 429
            code = json.loads((private / 'codes.jsonl').read_text().splitlines()[-1])['code']
            assert anonymous.post('verify', code='000000')[0] == 422
            assert anonymous.post('verify', code=code)[0] == 200
            assert anonymous.post('verify', code=code)[0] == 422
            data = anonymous.state()
            assert data['stage'] == 'quiz'
            assert all('answer' not in q for q in data['questions'])
            assert anonymous.call('/quiz/biography.php')[0] == 303
            assert anonymous.post('submit', answers={})[0] == 422
            assert anonymous.state()['stage'] == 'quiz'
            correct = {'activity': 'hike', 'drink': 'coffee', 'match': {'travel': 'map', 'reading': 'book', 'football': 'team'}}
            assert anonymous.post('submit', answers=correct)[0] == 200
            assert anonymous.state()['stage'] == 'passed'
            status, body, headers = anonymous.call('/quiz/biography.php')
            assert status == 200 and 'The early chapters' in body
            assert 'no-store' in headers['Cache-Control']
            assert anonymous.post('submit', answers=correct)[0] == 409
            # A distinct verified email with one incorrect match cannot unlock the bio.
            failed = Browser(base)
            failed.verify('rory-fail@example.test', private)
            wrong = {**correct, 'match': {**correct['match'], 'travel': 'book'}}
            assert failed.post('submit', answers=wrong)[0] == 200
            assert failed.state()['stage'] == 'used'
            assert failed.call('/quiz/biography.php')[0] == 303
            assert failed.post('submit', answers=correct)[0] == 409
            # Persisted results survive a fresh browser and case-normalized re-verification.
            state = json.loads((private / 'state.json').read_text())
            state['mail'] = []  # Advance past the resend cooldown for this test only.
            (private / 'state.json').write_text(json.dumps(state))
            returning = Browser(base)
            returning.verify('RORY-PASS@example.test', private)
            assert returning.state()['stage'] == 'passed'
            assert returning.call('/quiz/biography.php')[0] == 200
            notices = [json.loads(line) for line in (private / 'notifications.jsonl').read_text().splitlines()]
            assert len(notices) == 4, notices  # Two participants, once on verification and submission.
            assert all(n['to'] == 'owner@example.test' for n in notices)
            assert sum('New verified participant' in n['subject'] for n in notices) == 2
            assert any('rory-pass@example.test' in n['body'] and '5 of 5 correct (100%)' in n['body'] and 'Biography unlocked' in n['body'] for n in notices)
            assert any('rory-fail@example.test' in n['body'] and '4 of 5 correct (80%)' in n['body'] and 'Biography remains locked' in n['body'] for n in notices)
            assert all(' PST' not in n['body'] and (' EST' in n['body'] or ' EDT' in n['body']) for n in notices)
            assert 'score' not in failed.state() and 'score' not in returning.state()
            # Five invalid guesses exhaust the code, including in a fresh session.
            locked = Browser(base)
            locked.state()
            assert locked.post('send', email='rory-lock@example.test')[0] == 200
            code = json.loads((private / 'codes.jsonl').read_text().splitlines()[-1])['code']
            for _ in range(5):
                assert locked.post('verify', code='000000')[0] == 422
            assert locked.post('verify', code=code)[0] == 422
            # Expired code cannot verify.
            expired = Browser(base)
            expired.state()
            assert expired.post('send', email='rory-expired@example.test')[0] == 200
            code = json.loads((private / 'codes.jsonl').read_text().splitlines()[-1])['code']
            state = json.loads((private / 'state.json').read_text())
            for user in state['users'].values():
                if 'expires' in user:
                    user['expires'] = 0
            (private / 'state.json').write_text(json.dumps(state))
            assert expired.post('verify', code=code)[0] == 422
            assert Browser(base).call('/quiz/biography.php')[0] == 303
            # Retry privileges require the exact verified owner email and stay server-side.
            assert anonymous.state()['can_retry'] is False
            assert anonymous.post('retake')[0] == 403
            assert anonymous.post('submit', answers=correct, can_retry=True)[0] == 409
            unverified = Browser(base)
            unverified.state()
            assert unverified.post('retake', email='rorymcgrath@gmail.com')[0] == 403
            owner = Browser(base)
            owner.verify('RORYMCGRATH@gmail.com', private)
            assert owner.state()['can_retry'] is True
            assert owner.post('submit', answers=wrong)[0] == 200
            assert owner.state()['stage'] == 'used'
            assert owner.call('/quiz/biography.php')[0] == 303
            assert owner.post('retake')[0] == 200
            assert owner.state()['stage'] == 'quiz'
            assert owner.post('submit', answers=correct)[0] == 200
            assert owner.call('/quiz/biography.php')[0] == 200
            assert owner.post('retake')[0] == 200
            assert owner.call('/quiz/biography.php')[0] == 303
            assert owner.post('submit', answers=wrong)[0] == 200
            assert owner.post('submit', answers=correct)[0] == 200
            assert owner.call('/quiz/biography.php')[0] == 200
            assert failed.post('retake')[0] == 403
            assert failed.post('submit', answers=correct)[0] == 409
            assert len((private / 'notifications.jsonl').read_text().splitlines()) == 4  # Owner testing and invalid codes produce none.
            # Scoring counts all later answers even when the first answer is incorrect.
            scored = Browser(base)
            scored.verify('score-check@example.test', private)
            assert scored.post('submit', answers={**correct, 'activity': 'bake'})[0] == 200
            notices = [json.loads(line) for line in (private / 'notifications.jsonl').read_text().splitlines()]
            assert len(notices) == 6
            assert '4 of 5 correct (80%)' in notices[-1]['body']
            assert scored.post('submit', answers=correct)[0] == 409
            assert len((private / 'notifications.jsonl').read_text().splitlines()) == 6
            # A transport failure keeps the result valid and retains the pending notification.
            (private / 'notifications.jsonl').unlink()
            (private / 'notifications.jsonl').mkdir()
            pending = Browser(base)
            pending.verify('pending@example.test', private)
            assert pending.post('submit', answers=correct)[0] == 200
            assert pending.state()['stage'] == 'passed'
            saved = json.loads((private / 'state.json').read_text())
            assert len(saved['notifications']) == 2
            (private / 'notifications.jsonl').rmdir()
            for event in saved['notifications']:
                event['next_attempt'] = 0
            (private / 'state.json').write_text(json.dumps(saved))
            pending.state()
            assert len((private / 'notifications.jsonl').read_text().splitlines()) == 2
            assert json.loads((private / 'state.json').read_text())['notifications'] == []
            print('Notification checks passed: verified-only, deduplication, 100%/80% scores, owner exclusion, and delivery retry.')
            print('Quiz checks passed: verification, expiry, retry limits, server grading, single attempts, returning access, and biography protection.')
        finally:
            process.terminate()
            process.wait(timeout=5)
            log.close()

if __name__ == '__main__':
    main()
