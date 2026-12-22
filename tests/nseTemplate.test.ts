/**
 * Pins the shape of the notification service extension template, since nothing here compiles Swift.
 *
 * Mobile Inbox capture is guarded by `canImport`, so the file is byte-for-byte the plain rich push handler
 * when the Inbox pod is not in the extension target. When it is, the push is captured and awaited before
 * Klaviyo's handler runs, because that handler calls the content handler and ends the extension's time.
 * The expiry path has to cancel an unfinished capture, or the content handler could be called twice.
 */
const { readFileSync } = jest.requireActual<typeof import('fs')>('fs');
const { join } = jest.requireActual<typeof import('path')>('path');

const source = readFileSync(
  join(__dirname, '..', 'KlaviyoNotificationServiceExtension', 'KlaviyoNotificationService.swift'),
  'utf8'
);

const HANDLER = 'KlaviyoExtensionSDK.handleNotificationServiceDidReceivedRequest(';
const IF_INBOX = '#if canImport(KlaviyoInboxExtension)';

/** The text between `#if canImport(KlaviyoInboxExtension)` and `#else` inside didReceive, then up to `#endif`. */
function didReceiveBranches() {
  const start = source.indexOf('override func didReceive');
  const end = source.indexOf('override func serviceExtensionTimeWillExpire');
  const body = source.slice(start, end);
  const ifAt = body.indexOf(IF_INBOX);
  const elseAt = body.indexOf('#else');
  const endifAt = body.indexOf('#endif');
  return {
    before: body.slice(0, ifAt),
    inbox: body.slice(ifAt, elseAt),
    plain: body.slice(elseAt, endifAt)
  };
}

describe('KlaviyoNotificationService.swift template', () => {
  it('imports KlaviyoInboxExtension only when the module can be imported', () => {
    const importAt = source.indexOf('import KlaviyoInboxExtension');
    expect(importAt).toBeGreaterThan(-1);
    expect(source.slice(0, importAt)).toMatch(/#if canImport\(KlaviyoInboxExtension\)\s*$/);
    expect(source.indexOf('#endif', importAt)).toBeGreaterThan(importAt);
  });

  it('still imports KlaviyoSwiftExtension unconditionally', () => {
    expect(source).toMatch(/^import KlaviyoSwiftExtension$/m);
  });

  describe('didReceive', () => {
    it('calls Klaviyo handler once in each branch, so there is no path with none and none with two', () => {
      const { inbox, plain } = didReceiveBranches();
      expect(inbox.split(HANDLER).length - 1).toBe(1);
      expect(plain.split(HANDLER).length - 1).toBe(1);
    });

    it('captures, awaited, before it hands off to Klaviyo handler', () => {
      const { inbox } = didReceiveBranches();
      const capture = inbox.indexOf('await KlaviyoInboxExtensionSDK.capture(userInfo: request.content.userInfo)');
      const handler = inbox.indexOf(HANDLER);
      expect(capture).toBeGreaterThan(-1);
      expect(handler).toBeGreaterThan(capture);
    });

    it('does not hand off when the task was cancelled, between the capture and the handler', () => {
      const { inbox } = didReceiveBranches();
      const capture = inbox.indexOf('await KlaviyoInboxExtensionSDK.capture');
      const guardAt = inbox.indexOf('guard !Task.isCancelled else { return }');
      const handler = inbox.indexOf(HANDLER);
      expect(guardAt).toBeGreaterThan(capture);
      expect(handler).toBeGreaterThan(guardAt);
    });

    it('keeps the task so the expiry path can cancel it', () => {
      expect(didReceiveBranches().inbox).toContain('captureTask = Task {');
    });

    it('does not capture in the plain branch', () => {
      expect(didReceiveBranches().plain).not.toContain('KlaviyoInboxExtensionSDK');
    });

    it('is the original handler call in the plain branch', () => {
      expect(didReceiveBranches().plain).toContain(
        `${HANDLER}\n                request: self.request,\n                bestAttemptContent: bestAttemptContent,\n                contentHandler: contentHandler)`
      );
    });
  });

  describe('serviceExtensionTimeWillExpire', () => {
    const expiry = source.slice(source.indexOf('override func serviceExtensionTimeWillExpire'));

    it('cancels an unfinished capture, only when Inbox is linked, before it calls the expiry handler', () => {
      const guardedCancel = expiry.indexOf(`${IF_INBOX}\n        // Out of time`);
      const cancel = expiry.indexOf('captureTask?.cancel()');
      const handler = expiry.indexOf('KlaviyoExtensionSDK.handleNotificationServiceExtensionTimeWillExpireRequest(');
      expect(guardedCancel).toBeGreaterThan(-1);
      expect(cancel).toBeGreaterThan(guardedCancel);
      expect(handler).toBeGreaterThan(cancel);
    });

    it('still calls the expiry handler exactly once', () => {
      expect(expiry.split('handleNotificationServiceExtensionTimeWillExpireRequest(').length - 1).toBe(1);
    });
  });

  it('declares captureTask only when Inbox is linked', () => {
    const decl = source.indexOf('private var captureTask');
    expect(decl).toBeGreaterThan(-1);
    expect(source.slice(0, decl)).toMatch(/#if canImport\(KlaviyoInboxExtension\)\s*$/);
  });
});
