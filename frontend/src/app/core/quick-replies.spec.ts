import { STATUSES, Status } from './ticket.model';
import { QuickReply, quickRepliesFor } from './quick-replies';

const allReplies = (): QuickReply[] =>
  (['ADMIN', 'USER'] as const).flatMap((role) => [
    ...STATUSES.flatMap((status) => [...quickRepliesFor(role, status).replies]),
    ...quickRepliesFor(role, null).replies,
  ]);

describe('quick replies', () => {
  it('offers different replies to support and to the requester', () => {
    const support = quickRepliesFor('ADMIN', 'IN_PROGRESS').replies.map((r) => r.id);
    const requester = quickRepliesFor('USER', 'IN_PROGRESS').replies.map((r) => r.id);

    expect(support.length).toBeGreaterThan(0);
    expect(requester.length).toBeGreaterThan(0);
    expect(support.every((id) => id.startsWith('admin-'))).toBe(true);
    expect(requester.every((id) => id.startsWith('user-'))).toBe(true);
  });

  it('suggests an opening reply on a new ticket and a fix on a resolved one', () => {
    const onNew = quickRepliesFor('ADMIN', 'NEW').replies.map((r) => r.label);
    const onResolved = quickRepliesFor('ADMIN', 'RESOLVED').replies.map((r) => r.label);

    expect(onNew).toContain('Acknowledge');
    expect(onResolved).toContain('Fix applied');
    expect(onNew).not.toContain('Fix applied');
  });

  it('offers nothing on a closed ticket, where nobody can write', () => {
    expect(quickRepliesFor('ADMIN', 'CLOSED').replies).toEqual([]);
    expect(quickRepliesFor('USER', 'CLOSED').replies).toEqual([]);
  });

  it('warns support that a first reply moves a new ticket to In progress', () => {
    expect(quickRepliesFor('ADMIN', 'NEW').hint).toContain('In progress');
    expect(quickRepliesFor('ADMIN', 'IN_PROGRESS').hint).toBeNull();
  });

  it('warns the requester that any message reopens a resolved ticket, and offers no "it is fixed, thanks" there', () => {
    const set = quickRepliesFor('USER', 'RESOLVED');

    expect(set.hint).toContain('reopens');
    expect(set.replies.map((r) => r.id)).toEqual(['user-still-happening', 'user-came-back']);
    expect(set.replies.some((r) => /thank/i.test(r.text))).toBe(false);
    // while the ticket is still open, saying thanks or "I solved it" is fine
    expect(quickRepliesFor('USER', 'IN_PROGRESS').replies.map((r) => r.id)).toContain('user-thanks');
  });

  it('falls back to the replies that fit any open ticket when the status is unknown', () => {
    const requester = quickRepliesFor('USER', null).replies;
    expect(requester.length).toBeGreaterThan(0);
    expect(requester.some((r) => r.id === 'user-still-happening')).toBe(false);
    expect(quickRepliesFor('ADMIN', null).replies.some((r) => r.id === 'admin-fix-applied')).toBe(false);
  });

  it('has unique ids, short labels, and messages the server will accept', () => {
    const replies = allReplies();
    const byId = new Map(replies.map((r) => [r.id, r.text]));

    expect(replies.every((r) => byId.get(r.id) === r.text)).toBe(true); // the same id never means two texts
    for (const r of replies) {
      expect(r.label.length).toBeGreaterThan(0);
      expect(r.label.length).toBeLessThanOrEqual(30);
      expect(r.text.trim().length).toBeGreaterThan(0);
      expect(r.text.length).toBeLessThanOrEqual(2000);
    }
  });

  /**
   * The server reads a requester's message for words that raise the ticket's priority (see PriorityClassifier,
   * English and French). A suggested reply must never contain one, or sending it would escalate the ticket.
   */
  it('never puts priority-raising words in what a requester sends', () => {
    const risky =
      /\b(urgent\w*|asap|emergency|immediately|blockers?|outage|down|crash\w*|payments?|paiement|panne|plant\w+|locked|log\s?in|sign\s?in|not working|stopped working|doesn'?t work|timed out|error\s*5\d\d|data loss|security|breach\w*|hack\w*|compromised|unauthori[sz]ed|ransomware|malware|stolen|production|piratage)\b/i;
    const requesterReplies = (['NEW', 'IN_PROGRESS', 'RESOLVED'] as Status[])
      .flatMap((s) => [...quickRepliesFor('USER', s).replies])
      .concat([...quickRepliesFor('USER', null).replies]);

    expect(requesterReplies.length).toBeGreaterThan(0);
    for (const r of requesterReplies) expect(r.text).not.toMatch(risky);
  });
});
