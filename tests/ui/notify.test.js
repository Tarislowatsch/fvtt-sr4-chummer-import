import { describe, it, expect } from 'vitest';
import { errorText, notifyError } from '@ui/notify.js';

describe('errorText', () => {
  it.each([
    ['an Error', new Error('boom'), 'boom'],
    ['an object with a message', { message: 'plain' }, 'plain'],
    ['an object with a non-string message', { message: 42 }, '[object Object]'],
    ['a string', 'raw', 'raw'],
    ['null', null, 'null'],
    ['undefined', undefined, 'undefined'],
  ])('reads %s', (_label, err, expected) => {
    expect(errorText(err)).toBe(expected);
  });
});

describe('notifyError', () => {
  it('shows an error with the data and the error text', () => {
    notifyError('mod.failed', new Error('boom'), { file: 'a.xml' });

    expect(ui.notifications.error).toHaveBeenCalledWith(
      'mod.failed:{"file":"a.xml","error":"boom"}'
    );
    expect(ui.notifications.warn).not.toHaveBeenCalled();
  });

  it('shows a warning when asked to', () => {
    notifyError('mod.failed', 'raw', {}, 'warn');

    expect(ui.notifications.warn).toHaveBeenCalledWith(
      'mod.failed:{"error":"raw"}'
    );
    expect(ui.notifications.error).not.toHaveBeenCalled();
  });

  it('needs no data', () => {
    notifyError('mod.failed', new Error('boom'));

    expect(ui.notifications.error).toHaveBeenCalledWith(
      'mod.failed:{"error":"boom"}'
    );
  });
});
