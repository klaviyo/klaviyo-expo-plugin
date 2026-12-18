/**
 * Covers the extension pod pin through the ios mod chain, against a mocked Podfile and a mocked
 * klaviyo-react-native-sdk podspec.
 *
 * The extension has to run the same native version as the app, which gets the exact version the RN SDK
 * pins. An unversioned extension pod resolves to the newest version in the Klaviyo source instead, so the
 * plugin pins it, and updates only the lines it wrote.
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
const MARKER = '# @klaviyo-extension-pin';
const podspecPath = '/test/project/node_modules/klaviyo-react-native-sdk/klaviyo-react-native-sdk.podspec';

const base = `platform :ios, '15.1'
use_frameworks! :linkage => :static

target 'TestApp' do
  config = use_native_modules!
end
`;

const withTarget = (podLine: string) => `${base}
  target '${NSE}' do
    use_frameworks! :linkage => :static
    ${podLine}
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
async function runAndGetWrites(podfileContent: string): Promise<string[]> {
  fm.readFile.mockResolvedValue(podfileContent);
  fm.writeFile.mockResolvedValue(undefined);
  fm.dirExists.mockReturnValue(true);
  fm.copyFile.mockResolvedValue(undefined);

  const result = withKlaviyoIos(createMockIosConfig(), createMockIosProps()) as unknown as {
    mods?: { ios?: (config: unknown) => Promise<unknown> };
  };
  if (result.mods && result.mods.ios) {
    await result.mods.ios(result);
  }
  return fm.writeFile.mock.calls
    .filter((c: unknown[]) => typeof c[0] === 'string' && c[0].endsWith('/Podfile'))
    .map((c: unknown[]) => String(c[1]));
}

/**
 * The mocked readFile returns the same text to every mod, so each mod's write holds only its own change.
 * The env-var mod always writes once. The pod mod writes only when it changes something.
 */
const extensionPodLines = (podfile: string) =>
  podfile.split('\n').filter((l) => /^\s*pod\s+['"]KlaviyoSwiftExtension['"]/.test(l));

describe('withKlaviyoPodfile - extension pod pin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    existsSync.mockReset();
    readFileSync.mockReset();
  });

  describe('a new extension target', () => {
    it('pins the pod to the exact version the RN SDK pins', async () => {
      installSdk('klaviyo_swift_version = "5.7.0"');
      const writes = await runAndGetWrites(base);
      const written = writes.find((w) => w.includes(`target '${NSE}'`)) as string;
      expect(written).toBeDefined();
      expect(extensionPodLines(written)).toEqual([`    pod 'KlaviyoSwiftExtension', '5.7.0' ${MARKER}`]);
    });

    it('pins an earlier RN SDK to its own exact version', async () => {
      installSdk('s.dependency "KlaviyoSwift", "5.6.0"');
      const writes = await runAndGetWrites(base);
      const written = writes.find((w) => w.includes(`target '${NSE}'`)) as string;
      expect(extensionPodLines(written)).toEqual([`    pod 'KlaviyoSwiftExtension', '5.6.0' ${MARKER}`]);
    });

    it.each([
      ['the SDK is not installed', () => existsSync.mockReturnValue(false)],
      ['the SDK pins a branch', () => installSdk('klaviyo_swift_version = "rel/5.7.0"')],
      ['the SDK pins a range', () => installSdk('s.dependency "KlaviyoSwift", "~> 5.2.1"')]
    ])('leaves the pod unversioned when %s', async (_name, setup) => {
      setup();
      const writes = await runAndGetWrites(base);
      const written = writes.find((w) => w.includes(`target '${NSE}'`)) as string;
      expect(extensionPodLines(written)).toEqual(["    pod 'KlaviyoSwiftExtension'"]);
      expect(written).not.toContain(MARKER);
    });
  });

  describe('an existing extension target', () => {
    it('pins the bare pod an earlier plugin version wrote, and changes nothing else', async () => {
      installSdk('klaviyo_swift_version = "5.7.0"');
      const input = withTarget("pod 'KlaviyoSwiftExtension'");
      const writes = await runAndGetWrites(input);
      const updated = writes.find((w) => w.includes(MARKER)) as string;
      expect(updated).toBe(withTarget(`pod 'KlaviyoSwiftExtension', '5.7.0' ${MARKER}`));
    });

    it('moves a pin the plugin wrote when the RN SDK moves to a new native version', async () => {
      installSdk('klaviyo_swift_version = "5.8.0"');
      const input = withTarget(`pod 'KlaviyoSwiftExtension', '5.7.0' ${MARKER}`);
      const writes = await runAndGetWrites(input);
      const updated = writes.find((w) => w.includes("'5.8.0'")) as string;
      expect(updated).toBe(withTarget(`pod 'KlaviyoSwiftExtension', '5.8.0' ${MARKER}`));
    });

    it('suggests the pinned line, not the bare one, when the target has no pod', async () => {
      installSdk('klaviyo_swift_version = "5.7.0"');
      await runAndGetWrites(withTarget("# pod 'KlaviyoSwiftExtension'"));
      const warnings = warn.mock.calls.map((c: unknown[]) => String(c[0]));
      const missing = warnings.find((w) => w.includes('declares no')) as string;
      expect(missing).toContain(`pod 'KlaviyoSwiftExtension', '5.7.0' ${MARKER}`);
    });

    it('suggests the bare line when there is no exact version to pin to', async () => {
      installSdk('klaviyo_swift_version = "rel/5.7.0"');
      await runAndGetWrites(withTarget("# pod 'KlaviyoSwiftExtension'"));
      const warnings = warn.mock.calls.map((c: unknown[]) => String(c[0]));
      const missing = warnings.find((w) => w.includes('declares no')) as string;
      expect(missing).toContain("Add pod 'KlaviyoSwiftExtension' to it");
      expect(missing).not.toContain(MARKER);
    });

    it('does not write when the pin is already current', async () => {
      installSdk('klaviyo_swift_version = "5.7.0"');
      const writes = await runAndGetWrites(withTarget(`pod 'KlaviyoSwiftExtension', '5.7.0' ${MARKER}`));
      // Only the env-var mod writes. The pod mod has nothing to change.
      expect(writes).toHaveLength(1);
    });

    it('is stable across two runs, each starting from the previous result', async () => {
      installSdk('klaviyo_swift_version = "5.7.0"');
      const first = (await runAndGetWrites(withTarget("pod 'KlaviyoSwiftExtension'"))).find((w) =>
        w.includes(MARKER)
      ) as string;
      jest.clearAllMocks();
      const secondWrites = await runAndGetWrites(first);
      expect(secondWrites).toHaveLength(1);
      expect(extensionPodLines(first)).toHaveLength(1);
    });

    it.each([
      ['a version', "pod 'KlaviyoSwiftExtension', '5.4.0'"],
      ['a range', "pod  'KlaviyoSwiftExtension',  '~> 5.4'"],
      ['a git source', "pod 'KlaviyoSwiftExtension', :git => 'https://example.com/fork.git'"]
    ])('leaves %s the consumer chose alone', async (_name, line) => {
      installSdk('klaviyo_swift_version = "5.8.0"');
      const writes = await runAndGetWrites(withTarget(line));
      // One write, from the env-var mod. The pod mod must not rewrite anything.
      expect(writes).toHaveLength(1);
      expect(writes.some((w) => w.includes('5.8.0'))).toBe(false);
    });

    it('leaves a pin it wrote, and warns, when the RN SDK version can no longer be read', async () => {
      existsSync.mockReturnValue(false);
      const writes = await runAndGetWrites(withTarget(`pod 'KlaviyoSwiftExtension', '5.7.0' ${MARKER}`));
      expect(writes).toHaveLength(1);
      const warnings = warn.mock.calls.map((c: unknown[]) => String(c[0]));
      expect(warnings.some((w) => w.includes('Could not find an exact'))).toBe(true);
    });

    it('updates only the extension target, not the same pod in another target', async () => {
      installSdk('klaviyo_swift_version = "5.7.0"');
      const input = `${base}
  target 'SomeOtherExtension' do
    pod 'KlaviyoSwiftExtension'
  end

  target '${NSE}' do
    pod 'KlaviyoSwiftExtension'
  end
`;
      const writes = await runAndGetWrites(input);
      const updated = writes.find((w) => w.includes(MARKER)) as string;
      expect(extensionPodLines(updated)).toEqual([
        "    pod 'KlaviyoSwiftExtension'",
        `    pod 'KlaviyoSwiftExtension', '5.7.0' ${MARKER}`
      ]);
      expect(updated.indexOf(MARKER)).toBeGreaterThan(updated.indexOf(`target '${NSE}'`));
    });
  });
});
