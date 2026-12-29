import test from 'node:test';
import assert from 'node:assert/strict';
import { reminderTemplates } from './reminderTemplates.ts';
import { reminderEmail } from '../../supabase/functions/admin-school-reminders/reminder-email.ts';

test('reminders escape school names and message text in HTML, while retaining plain text', () => {
  const mail = reminderEmail('School <img src=x>', 'Reminder', 'Hello <script>alert(1)</script> & goodbye');
  assert.ok(!mail.html.includes('<script>'));
  assert.ok(mail.html.includes('&lt;script&gt;'));
  assert.ok(mail.html.includes('School &lt;img src=x&gt;'));
  assert.ok(mail.plain.includes('School <img src=x>'));
  assert.ok(mail.plain.includes('https://schools.bookaclass.gr/'));
});

test('email headers and message lengths are validated', () => {
  assert.throws(() => reminderEmail('School', 'hello\r\nBcc: other@example.com', 'body'));
  assert.throws(() => reminderEmail('School', 'hello', '  '));
  assert.throws(() => reminderEmail('School', 'x'.repeat(181), 'body'));
  assert.throws(() => reminderEmail('School', 'hello', 'x'.repeat(10001)));
});

test('all built-in reminders have unique keys and produce a valid personalized email', () => {
  assert.equal(new Set(reminderTemplates.map(t => t.key)).size, reminderTemplates.length);
  for (const template of reminderTemplates.filter(t => t.key !== 'custom')) {
    const result = reminderEmail('School', template.subject, template.body);
    assert.ok(result.plain.includes(template.body));
  }
});
