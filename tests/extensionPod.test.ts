/**
 * Covers the notification service extension's pod line: what the plugin writes, and which existing lines it
 * will update. A line it wrote (bare, or carrying its marker) follows the RN SDK's version. Anything a consumer
 * chose is left alone.
 */
import { EXTENSION_POD_MARKER, extensionPodDeclaration, updateExtensionPod } from '../plugin/support/extensionPod';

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

  it('removes the plugin\'s version when the RN SDK now pins a range or branch, as for a fresh target', () => {
    const result = updateExtensionPod(block(PINNED('5.7.0')), undefined, true);
    expect(result.block).toBe(block("pod 'KlaviyoSwiftExtension'"));
    expect(result.note).toContain('no longer pins an exact');
    expect(result.warning).toBeUndefined();
  });

  it('keeps that removal stable: the bare line it leaves is not pinned or changed again without an exact version', () => {
    const bare = block("pod 'KlaviyoSwiftExtension'");
    expect(updateExtensionPod(bare, undefined, true).block).toBe(bare);
  });

  it('leaves a pinned line alone, and warns, when the current version is unknown', () => {
    const input = block(PINNED('5.7.0'));
    const result = updateExtensionPod(input);
    expect(result.block).toBe(input);
    expect(result.warning).toContain('Could not read');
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
