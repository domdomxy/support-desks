import { takeEvents } from './realtime.service';

describe('takeEvents', () => {
  it('returns every complete event and keeps the unfinished one for later', () => {
    const first = takeEvents('event:ready\ndata:ok\n\nevent:ticket\ndata:{"ticketId":4}\n\nevent:ticket\ndata:{"tick');
    expect(first.events).toEqual([
      { name: 'ready', data: 'ok' },
      { name: 'ticket', data: '{"ticketId":4}' },
    ]);

    const second = takeEvents(first.rest + 'etId":9}\n\n');
    expect(second.events).toEqual([{ name: 'ticket', data: '{"ticketId":9}' }]);
    expect(second.rest).toBe('');
  });

  it('ignores keep-alive comments and understands CRLF line ends', () => {
    const result = takeEvents(':keepalive\n\nevent: ticket\r\ndata: {"ticketId":1}\r\n\r\n');
    expect(result.events).toEqual([{ name: 'ticket', data: '{"ticketId":1}' }]);
  });
});
