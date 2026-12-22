/**
 * Covers the notification service extension's pod line: what the plugin writes, and which existing lines it
 * will update. A line it wrote (bare, or carrying its marker) follows the RN SDK's version. Anything a consumer
 * chose is left alone.
 */
import {
  EXTENSION_POD_MARKER,
  INBOX_EXTENSION_POD_MARKER,
  extensionPodDeclaration,
  inboxExtensionPodDeclaration,
  updateExtensionPod,
  updateInboxExtensionPod
} from '../plugin/support/extensionPod';

const block = (line: string) => `  target 'KlaviyoNotificationServiceExtension' do\n    ${line}\n  end`;
const PINNED = (v: string) => `pod 'KlaviyoSwiftExtension', '${v}' ${EXTENSION_POD_MARKER}`;

describe('extensionPodDeclaration', () => {
  it('pins and marks the line when a version is known', () => {
    expect(extensionPodDeclaration('5.7.0')).toBe("pod 'KlaviyoSwiftExtension', '5.7.0' # @klaviyo-extension-pin");
  });

  it('is the bare pod, with no marker, when no version is known', () => {
    expect(extensionPodDeclaration()).toBe("pod 'KlaviyoSwiftExtension'");
    expect(extensionPodDeclaration(undefined)).not.toContain(EXTENSION_POD_MARKER);
  });
});

describe('updateExtensionPod', () => {
  it('moves a line the plugin pinned to the current version', () => {
    const result = updateExtensionPod(block(PINNED('5.7.0')), '5.8.0');
    expect(result.block).toBe(block(PINNED('5.8.0')));
    expect(result.note).toContain('5.8.0');
  });

  it('does nothing when the line already has the current version', () => {
    const input = block(PINNED('5.7.0'));
    const result = updateExtensionPod(input, '5.7.0');
    expect(result.block).toBe(input);
    expect(result.note).toBeUndefined();
  });

  it('leaves a pinned line alone, and warns, when the current version is unknown', () => {
    const input = block(PINNED('5.7.0'));
    const result = updateExtensionPod(input);
    expect(result.block).toBe(input);
    expect(result.warning).toContain('Could not find an exact');
  });

  it('pins the bare unversioned line that earlier plugin versions wrote', () => {
    const result = updateExtensionPod(block("pod 'KlaviyoSwiftExtension'"), '5.7.0');
    expect(result.block).toBe(block(PINNED('5.7.0')));
  });

  it('keeps the indentation and the target block around the line', () => {
    const input = `target 'KlaviyoNotificationServiceExtension' do\n      pod "KlaviyoSwiftExtension"\nend`;
    expect(updateExtensionPod(input, '5.7.0').block).toBe(
      `target 'KlaviyoNotificationServiceExtension' do\n      ${PINNED('5.7.0')}\nend`
    );
  });

  it('leaves the bare line alone when there is no version to pin it to', () => {
    const input = block("pod 'KlaviyoSwiftExtension'");
    const result = updateExtensionPod(input);
    expect(result.block).toBe(input);
    expect(result.warning).toBeUndefined();
  });

  it.each([
    ['a version', "pod 'KlaviyoSwiftExtension', '5.4.0'"],
    ['a range', "pod  'KlaviyoSwiftExtension',  '~> 5.4'"],
    ['a git source', "pod 'KlaviyoSwiftExtension', :git => 'https://example.com/fork.git'"],
    ['a trailing comment', "pod 'KlaviyoSwiftExtension' # kept on purpose"],
    ['a commented-out line', "# pod 'KlaviyoSwiftExtension'"]
  ])('leaves a line with %s alone', (_name, line) => {
    const input = block(line);
    const result = updateExtensionPod(input, '5.8.0');
    expect(result.block).toBe(input);
    expect(result.note).toBeUndefined();
  });
});

const INBOX_PINNED = (v: string) => `pod 'KlaviyoInboxExtension', '${v}' ${INBOX_EXTENSION_POD_MARKER}`;
const twoPods = (inboxLine: string) =>
  `  target 'KlaviyoNotificationServiceExtension' do\n    ${PINNED('5.8.0')}\n    ${inboxLine}\n  end`;

describe('inboxExtensionPodDeclaration', () => {
  it('pins and marks the line when a version is known', () => {
    expect(inboxExtensionPodDeclaration('5.8.0')).toBe("pod 'KlaviyoInboxExtension', '5.8.0' # @klaviyo-inbox-extension-pin");
  });

  it('still marks the line when no version is known, so the plugin keeps owning it', () => {
    expect(inboxExtensionPodDeclaration()).toBe("pod 'KlaviyoInboxExtension' # @klaviyo-inbox-extension-pin");
  });

  it('uses a different marker from the extension pod, so each line is updated on its own', () => {
    expect(INBOX_EXTENSION_POD_MARKER).not.toBe(EXTENSION_POD_MARKER);
  });
});

describe('updateInboxExtensionPod', () => {
  describe('when Inbox is on', () => {
    it('adds the pinned, marked line under the KlaviyoSwiftExtension pod', () => {
      const result = updateInboxExtensionPod(block(PINNED('5.8.0')), true, '5.8.0');
      expect(result.block).toBe(twoPods(INBOX_PINNED('5.8.0')));
      expect(result.note).toContain('5.8.0');
    });

    it('adds the line unpinned, but marked, when no version is known', () => {
      const result = updateInboxExtensionPod(block("pod 'KlaviyoSwiftExtension'"), true);
      expect(result.block).toContain("    pod 'KlaviyoInboxExtension' # @klaviyo-inbox-extension-pin\n");
    });

    it('keeps the indentation of the KlaviyoSwiftExtension line', () => {
      const input = `target 'KlaviyoNotificationServiceExtension' do\n      pod "KlaviyoSwiftExtension"\nend`;
      expect(updateInboxExtensionPod(input, true, '5.8.0').block).toBe(
        `target 'KlaviyoNotificationServiceExtension' do\n      pod "KlaviyoSwiftExtension"\n      ${INBOX_PINNED('5.8.0')}\nend`
      );
    });

    it('moves a line the plugin wrote to the current version', () => {
      const result = updateInboxExtensionPod(twoPods(INBOX_PINNED('5.7.0')), true, '5.8.0');
      expect(result.block).toBe(twoPods(INBOX_PINNED('5.8.0')));
      expect(result.note).toContain('5.8.0');
    });

    it('does nothing when the line already has the current version', () => {
      const input = twoPods(INBOX_PINNED('5.8.0'));
      const result = updateInboxExtensionPod(input, true, '5.8.0');
      expect(result.block).toBe(input);
      expect(result.note).toBeUndefined();
    });

    it('leaves a pinned line alone, and warns, when the current version is unknown', () => {
      const input = twoPods(INBOX_PINNED('5.8.0'));
      const result = updateInboxExtensionPod(input, true);
      expect(result.block).toBe(input);
      expect(result.warning).toContain('Could not find an exact');
    });

    it('leaves a line the consumer wrote alone, and adds no second one', () => {
      const input = twoPods("pod 'KlaviyoInboxExtension', '~> 5.8'");
      const result = updateInboxExtensionPod(input, true, '5.8.0');
      expect(result.block).toBe(input);
      expect(result.note).toBeUndefined();
    });

    it('ignores a commented-out line and adds the real one', () => {
      const result = updateInboxExtensionPod(twoPods("# pod 'KlaviyoInboxExtension'"), true, '5.8.0');
      expect(result.block.match(/^\s*pod 'KlaviyoInboxExtension'/gm)).toHaveLength(1);
    });

    it.each([
      ['a trailing comma', "pod 'KlaviyoSwiftExtension',\n      '5.8.0'"],
      ['a trailing comma and comment', "pod 'KlaviyoSwiftExtension', # pinned\n      '5.8.0'"]
    ])('warns, and changes nothing, when the KlaviyoSwiftExtension pod spans lines (%s)', (_name, pod) => {
      const input = `  target 'KlaviyoNotificationServiceExtension' do\n    ${pod}\n  end`;
      const result = updateInboxExtensionPod(input, true, '5.8.0');
      expect(result.block).toBe(input);
      expect(result.warning).toContain(INBOX_PINNED('5.8.0'));
    });

    it('warns, and changes nothing, when the target has no KlaviyoSwiftExtension pod to follow', () => {
      const input = block("# pod 'KlaviyoSwiftExtension'");
      const result = updateInboxExtensionPod(input, true, '5.8.0');
      expect(result.block).toBe(input);
      expect(result.warning).toContain(INBOX_PINNED('5.8.0'));
    });
  });

  describe('when Inbox is off', () => {
    it('removes a line the plugin wrote, leaving no blank line behind', () => {
      const result = updateInboxExtensionPod(twoPods(INBOX_PINNED('5.8.0')), false, '5.8.0');
      expect(result.block).toBe(block(PINNED('5.8.0')));
      expect(result.note).toContain('Removed');
    });

    it('removes the unpinned marked line too', () => {
      const result = updateInboxExtensionPod(twoPods(`pod 'KlaviyoInboxExtension' ${INBOX_EXTENSION_POD_MARKER}`), false);
      expect(result.block).toBe(block(PINNED('5.8.0')));
    });

    it('never removes a line the consumer wrote', () => {
      const input = twoPods("pod 'KlaviyoInboxExtension', '5.8.0'");
      expect(updateInboxExtensionPod(input, false, '5.8.0').block).toBe(input);
    });

    it('changes nothing when there is no Inbox line', () => {
      const input = block(PINNED('5.8.0'));
      const result = updateInboxExtensionPod(input, false, '5.8.0');
      expect(result.block).toBe(input);
      expect(result.note).toBeUndefined();
    });
  });
});
