/**
 * Covers the KlaviyoInboxExtension pod through the ios mod chain, against a mocked Podfile and a mocked
 * klaviyo-react-native-sdk podspec.
 *
 * Mobile Inbox captures each push in the notification service extension, so ios.inboxEnabled adds the pod
 * to that target, pinned to the same exact version as the app, and removes it again when the prop is turned
 * off. Only a line the plugin wrote is ever moved or removed.
 */
import * as fs from 'fs';
import withKlaviyoIos from '../plugin/withKlaviyoIos';
import { FileManager } from '../plugin/support/fileManager';
import { KlaviyoLog } from '../plugin/support/logger';
import { createMockIosConfig, createMockIosProps } from './utils/testHelpers';

// tests/setup.ts replaces these modules with jest mocks, so these are mock functions at runtime.
const fm = FileManager as unknown as Record<string, jest.Mock>;
const warn = KlaviyoLog.warn as unknown as jest.Mock;
const existsSync = fs.existsSync as unknown as jest.Mock;
const readFileSync = fs.readFileSync as unknown as jest.Mock;

const NSE = 'KlaviyoNotificationServiceExtension';
const SWIFT_MARKER = '# @klaviyo-extension-pin';
const INBOX_MARKER = '# @klaviyo-inbox-extension-pin';
const podspecPath = '/test/project/node_modules/klaviyo-react-native-sdk/klaviyo-react-native-sdk.podspec';

const base = `platform :ios, '15.1'
use_frameworks! :linkage => :static

target 'TestApp' do
  config = use_native_modules!
end
`;

const swiftLine = (v: string) => `pod 'KlaviyoSwiftExtension', '${v}' ${SWIFT_MARKER}`;
const inboxLine = (v: string) => `pod 'KlaviyoInboxExtension', '${v}' ${INBOX_MARKER}`;

const withTarget = (...podLines: string[]) => `${base}
  target '${NSE}' do
    use_frameworks! :linkage => :static
${podLines.map((l) => `    ${l}`).join('\n')}
  end
`;

/** The app has klaviyo-react-native-sdk installed, with a podspec containing the given line. */
function installSdk(podspecLine: string) {
  existsSync.mockImplementation((p: string) => p === podspecPath);
  readFileSync.mockImplementation((p: string) => {
    if (p === podspecPath) return `${podspecLine}\n`;
    throw new Error(`unexpected read: ${p}`);
  });
}

/** Runs the ios mod chain over a Podfile and returns every Podfile write. */
async function runAndGetWrites(podfileContent: string, props = createMockIosProps({ inboxEnabled: true })): Promise<string[]> {
  fm.readFile.mockResolvedValue(podfileContent);
  fm.writeFile.mockResolvedValue(undefined);
  fm.dirExists.mockReturnValue(true);
  fm.copyFile.mockResolvedValue(undefined);

  const result = withKlaviyoIos(createMockIosConfig(), props) as unknown as {
    mods?: { ios?: (config: unknown) => Promise<unknown> };
  };
  if (result.mods && result.mods.ios) {
    await result.mods.ios(result);
  }
  return fm.writeFile.mock.calls
    .filter((c: unknown[]) => typeof c[0] === 'string' && c[0].endsWith('/Podfile'))
    .map((c: unknown[]) => String(c[1]));
}

/** The env-var mod always writes, with the flags. The pod mod's write is the one without them. */
const podWrite = (writes: string[]) => writes.find((w) => !w.includes("ENV['KLAVIYO_INCLUDE"));

const inboxPodLines = (podfile: string) =>
  podfile.split('\n').filter((l) => /^\s*pod\s+['"]KlaviyoInboxExtension['"]/.test(l));

const warnings = () => warn.mock.calls.map((c: unknown[]) => String(c[0]));

describe('withKlaviyoPodfile - KlaviyoInboxExtension pod', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    existsSync.mockReset();
    readFileSync.mockReset();
  });

  describe('a new extension target', () => {
    it('adds the pinned Inbox pod next to the extension pod when Inbox is on', async () => {
      installSdk('klaviyo_swift_version = "5.8.0"');
      const written = (await runAndGetWrites(base)).find((w) => w.includes(`target '${NSE}'`)) as string;
      expect(written).toBeDefined();
      expect(written).toContain(`    ${swiftLine('5.8.0')}\n    ${inboxLine('5.8.0')}\n`);
    });

    it('adds no Inbox pod when Inbox is off, which is the default', async () => {
      installSdk('klaviyo_swift_version = "5.8.0"');
      const written = (await runAndGetWrites(base, createMockIosProps())).find((w) => w.includes(`target '${NSE}'`)) as string;
      expect(inboxPodLines(written)).toEqual([]);
    });

    it('marks the Inbox pod even when the RN SDK pins no exact version', async () => {
      installSdk('klaviyo_swift_version = "rel/5.8.0"');
      const written = (await runAndGetWrites(base)).find((w) => w.includes(`target '${NSE}'`)) as string;
      expect(inboxPodLines(written)).toEqual([`    pod 'KlaviyoInboxExtension' ${INBOX_MARKER}`]);
    });

    it('adds no Inbox pod when the extension is off, because there is no target to put it in', async () => {
      installSdk('klaviyo_swift_version = "5.8.0"');
      const writes = await runAndGetWrites(base, createMockIosProps({ inboxEnabled: true, includeNotificationServiceExtension: false }));
      expect(writes.some((w) => w.includes('KlaviyoInboxExtension'))).toBe(false);
    });
  });

  describe('an existing extension target', () => {
    it('adds the Inbox pod when Inbox is turned on, and changes nothing else', async () => {
      installSdk('klaviyo_swift_version = "5.8.0"');
      const writes = await runAndGetWrites(withTarget(swiftLine('5.8.0')));
      expect(podWrite(writes)).toBe(withTarget(swiftLine('5.8.0'), inboxLine('5.8.0')));
    });

    it('moves both pins when the RN SDK moves to a new native version', async () => {
      installSdk('klaviyo_swift_version = "5.9.0"');
      const writes = await runAndGetWrites(withTarget(swiftLine('5.8.0'), inboxLine('5.8.0')));
      expect(podWrite(writes)).toBe(withTarget(swiftLine('5.9.0'), inboxLine('5.9.0')));
    });

    it('removes the Inbox pod when Inbox is turned off, and keeps the extension pod', async () => {
      installSdk('klaviyo_swift_version = "5.8.0"');
      const writes = await runAndGetWrites(withTarget(swiftLine('5.8.0'), inboxLine('5.8.0')), createMockIosProps());
      expect(podWrite(writes)).toBe(withTarget(swiftLine('5.8.0')));
    });

    it('writes nothing for the pods when they are already right', async () => {
      installSdk('klaviyo_swift_version = "5.8.0"');
      const writes = await runAndGetWrites(withTarget(swiftLine('5.8.0'), inboxLine('5.8.0')));
      expect(podWrite(writes)).toBeUndefined();
    });

    it('leaves an Inbox pod line the consumer wrote alone, whether Inbox is on or off', async () => {
      installSdk('klaviyo_swift_version = "5.8.0"');
      const input = withTarget(swiftLine('5.8.0'), "pod 'KlaviyoInboxExtension', '5.8.0'");
      expect(podWrite(await runAndGetWrites(input))).toBeUndefined();
      expect(podWrite(await runAndGetWrites(input, createMockIosProps()))).toBeUndefined();
    });

    it('adds the Inbox pod to a target that still has the bare extension pod an old plugin wrote', async () => {
      installSdk('klaviyo_swift_version = "5.8.0"');
      const writes = await runAndGetWrites(withTarget("pod 'KlaviyoSwiftExtension'"));
      expect(podWrite(writes)).toBe(withTarget(swiftLine('5.8.0'), inboxLine('5.8.0')));
    });
  });

  describe('the RN SDK version warning', () => {
    const inboxVersionWarning = () => warnings().filter((w) => w.includes('does not include Mobile Inbox'));

    it('warns when Inbox is on and the RN SDK pins a native version older than 5.8.0', async () => {
      installSdk('klaviyo_swift_version = "5.7.0"');
      await runAndGetWrites(base);
      expect(inboxVersionWarning()).toHaveLength(1);
    });

    it.each([
      ['5.8.0', 'klaviyo_swift_version = "5.8.0"'],
      ['a branch of 5.8.0', 'klaviyo_swift_version = "rel/5.8.0"']
    ])('does not warn when the RN SDK pins %s', async (_name, line) => {
      installSdk(line);
      await runAndGetWrites(base);
      expect(inboxVersionWarning()).toHaveLength(0);
    });

    it('does not warn when the version cannot be read, because that would be a guess', async () => {
      existsSync.mockReturnValue(false);
      await runAndGetWrites(base);
      expect(inboxVersionWarning()).toHaveLength(0);
    });

    it('does not warn when Inbox is off', async () => {
      installSdk('klaviyo_swift_version = "5.7.0"');
      await runAndGetWrites(base, createMockIosProps());
      expect(inboxVersionWarning()).toHaveLength(0);
    });
  });
});
