import { Role } from './auth.model';
import { Status } from './ticket.model';

/** A ready-to-send message. Picking one puts `text` in the message box, where it can still be edited. */
export interface QuickReply {
  readonly id: string;
  /** Short name shown in the list. */
  readonly label: string;
  readonly text: string;
}

/** The replies on offer for one situation, and what to know before sending any of them. */
export interface QuickReplySet {
  readonly replies: readonly QuickReply[];
  readonly hint: string | null;
}

const reply = (id: string, label: string, text: string): QuickReply => ({ id, label, text });

/*
 * Support (admin) replies.
 * They are written to be sent as they are: polite, specific about what happens next, and without promises
 * about dates or outcomes that support may not be able to keep.
 */
const ACKNOWLEDGE = reply(
  'admin-acknowledge',
  'Acknowledge',
  'Hello, thank you for contacting us. We have received your ticket and are looking into it now. ' +
    'We will update you here as soon as we know more.',
);
const ASK_DETAILS = reply(
  'admin-ask-details',
  'Ask for details',
  'To help us investigate, could you tell us what you were doing when this happened and share any error message or screenshot you have?',
);
const ASK_DEVICE = reply(
  'admin-ask-device',
  'Ask for device and version',
  'Could you tell us which device, browser or app version you are using? It will help us reproduce the problem.',
);
const STILL_WORKING = reply(
  'admin-still-working',
  'Still working on it',
  'Thank you for your patience. We are still working on this and will update you here as soon as there is progress.',
);
const TRY_AGAIN = reply(
  'admin-try-again',
  'Please try again',
  'We have made a change on our side. Could you please try again and let us know whether the problem is still there?',
);
const PASSED_ON = reply(
  'admin-passed-on',
  'Passed to a specialist team',
  'We have passed your ticket to the team that can resolve this. We will keep you informed here.',
);
const FIX_APPLIED = reply(
  'admin-fix-applied',
  'Fix applied',
  'We have applied a fix. Please check on your side and let us know if everything works as expected. ' +
    'If the problem comes back, just reply here and we will reopen the ticket.',
);
const CLOSING_SOON = reply(
  'admin-closing-soon',
  'Closing soon',
  'We have not heard back from you, so we will close this ticket in the next few days. If you still need help, please reply here.',
);
const THANKS_FOR_DETAILS = reply(
  'admin-thanks-details',
  'Thanks for the details',
  'Thank you, that information is very helpful.',
);
const SORRY_FOR_WAIT = reply(
  'admin-sorry-wait',
  'Sorry for the wait',
  'Sorry for the wait, and thank you for your patience.',
);

const ADMIN_BY_STATUS: Record<Status, QuickReplySet> = {
  NEW: {
    replies: [ACKNOWLEDGE, ASK_DETAILS, ASK_DEVICE, THANKS_FOR_DETAILS, SORRY_FOR_WAIT],
    // the server does this when support writes first
    hint: 'Your first reply moves this ticket to In progress.',
  },
  IN_PROGRESS: {
    replies: [STILL_WORKING, TRY_AGAIN, ASK_DETAILS, PASSED_ON, THANKS_FOR_DETAILS, SORRY_FOR_WAIT],
    hint: null,
  },
  RESOLVED: {
    replies: [FIX_APPLIED, CLOSING_SOON, THANKS_FOR_DETAILS],
    hint: null,
  },
  CLOSED: { replies: [], hint: null },
};

/** Used when the status is not known: only what fits every open ticket. */
const ADMIN_ANY: QuickReplySet = {
  replies: [ACKNOWLEDGE, ASK_DETAILS, STILL_WORKING, THANKS_FOR_DETAILS, SORRY_FOR_WAIT],
  hint: null,
};

/*
 * Requester replies.
 * Two things on the server shape these. A message from the requester on a RESOLVED ticket reopens it, so no
 * "thank you, it is fixed" is offered there. And the text of a requester's message is read for words that
 * raise the ticket's priority (urgent, crash, payment, not working, down...), so none of these use such words.
 */
const ASK_UPDATE = reply('user-ask-update', 'Ask for an update', 'Hello, is there any update on my ticket? Thank you for your help.');
const ASK_ESTIMATE = reply(
  'user-ask-estimate',
  'Ask when it will be fixed',
  'Thank you for looking into this. Do you have an idea of when it might be fixed?',
);
const ADD_DETAILS = reply('user-add-details', 'Add details', 'Here is some more information that may help: ');
const TRIED_STILL_THERE = reply(
  'user-tried',
  'I tried it, still the same',
  'I tried what you suggested and the problem is still there. Here is what happened: ',
);
const SOLVED_MYSELF = reply(
  'user-solved',
  'I solved it myself',
  'I found a solution myself, so you do not need to take any further action. Thank you!',
);
const SAY_THANKS = reply('user-thanks', 'Say thanks', 'Thank you for your help.');
const STILL_HAPPENING = reply(
  'user-still-happening',
  'It is still happening',
  'The problem is still happening on my side. Could you please take another look?',
);
const CAME_BACK = reply(
  'user-came-back',
  'It came back',
  'The fix worked for a while, but the problem has come back. Here is what I see now: ',
);

const USER_OPEN: QuickReplySet = {
  replies: [ASK_UPDATE, ASK_ESTIMATE, ADD_DETAILS, TRIED_STILL_THERE, SOLVED_MYSELF, SAY_THANKS],
  hint: null,
};

const USER_BY_STATUS: Record<Status, QuickReplySet> = {
  NEW: USER_OPEN,
  IN_PROGRESS: USER_OPEN,
  RESOLVED: {
    replies: [STILL_HAPPENING, CAME_BACK],
    hint: 'This ticket is marked as resolved. Sending any message reopens it.',
  },
  CLOSED: { replies: [], hint: null },
};

/** Used when the status is not known: only what is safe on any open ticket. */
const USER_ANY: QuickReplySet = {
  replies: [ASK_UPDATE, ADD_DETAILS, SAY_THANKS],
  hint: null,
};

/** The ready-to-send replies for the person on this side of the conversation, given the ticket's status. */
export function quickRepliesFor(role: Role, status: Status | null): QuickReplySet {
  if (role === 'ADMIN') return status ? ADMIN_BY_STATUS[status] : ADMIN_ANY;
  return status ? USER_BY_STATUS[status] : USER_ANY;
}
