/**
 * Covers the CocoaPods source block that withKlaviyoPodfileEnvVars writes at the top of the Podfile.
 *
 * CocoaPods trunk is read-only, so native iOS SDK releases after 5.6.0 are served from the
 * klaviyo-swift-sdk repository's Specs/ folder. The RN SDK installs the native SDK as CocoaPods by default,
 * and the Expo module's own unversioned KlaviyoSwift pod resolves to the same pods, so the plugin only has to
 * add the two `source` lines. (Swift Package Manager is an opt-in on the RN SDK that Expo cannot share, since
 * two pods linking the package duplicate its symbols.) These tests pin the shape of that block and, above
 * all, that re-running prebuild replaces it instead of stacking a second copy.
 */
import withKlaviyoIos from '../plugin/withKlaviyoIos';
import { FileManager } from '../plugin/support/fileManager';
import { createMockIosConfig, createMockIosProps } from './utils/testHelpers';

// tests/setup.ts replaces the module with jest mocks, so these are mock functions at runtime.
const fm = FileManager as unknown as Record<string, jest.Mock>;

const BEGIN = '# @klaviyo-legacy-pods begin';
const END = '# @klaviyo-legacy-pods end';
const KLAVIYO_SOURCE = "source 'https://github.com/klaviyo/klaviyo-swift-sdk.git'";
const CDN_SOURCE = "source 'https://cdn.cocoapods.org/'";

const base = `# Set by expo-router.
ENV['RNS_GAMMA_ENABLED'] ||= '1'
require File.join(File.dirname(\`node --print "require.resolve('expo/package.json')"\`), "scripts/autolinking")

platform :ios, '15.1'

target 'TestApp' do
  config = use_native_modules!
end
`;

/** Runs the ios mod chain and returns the Podfile write that carries the legacy block. */
async function runAndGetLegacyWrite(podfileContent: string): Promise<string> {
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

  const writes: string[] = fm.writeFile.mock.calls
    .filter((c: unknown[]) => typeof c[0] === 'string' && c[0].endsWith('/Podfile'))
    .map((c: unknown[]) => String(c[1]));
  const withBlock = writes.find((w) => w.includes(BEGIN));
  // Asserted unconditionally: a mod that threw before writing must fail the test, not skip it.
  expect(withBlock).toBeDefined();
  return withBlock as string;
}

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

describe('withKlaviyoPodfileEnvVars - legacy CocoaPods block', () => {
  beforeEach(() => jest.clearAllMocks());

  it('writes the two source lines between markers', async () => {
    const podfile = await runAndGetLegacyWrite(base);
    const block = podfile.slice(podfile.indexOf(BEGIN), podfile.indexOf(END) + END.length);
    expect(block.split('\n')).toEqual([BEGIN, KLAVIYO_SOURCE, CDN_SOURCE, END]);
    // The RN SDK installs CocoaPods by default, so the plugin sets no switch.
    expect(podfile).not.toContain('KLAVIYO_NATIVE_VIA');
  });

  it('puts the block above everything else, Klaviyo source first', async () => {
    const podfile = await runAndGetLegacyWrite(base);
    // CocoaPods reads the sources in order, so ours must precede the CDN line, and both must
    // come before any target.
    expect(podfile.startsWith(BEGIN)).toBe(true);
    expect(podfile.indexOf(KLAVIYO_SOURCE)).toBeLessThan(podfile.indexOf(CDN_SOURCE));
    expect(podfile.indexOf(END)).toBeLessThan(podfile.indexOf("target 'TestApp' do"));
  });

  it('keeps the rest of the Podfile intact', async () => {
    const podfile = await runAndGetLegacyWrite(base);
    expect(podfile).toContain("ENV['RNS_GAMMA_ENABLED'] ||= '1'");
    expect(podfile).toContain("platform :ios, '15.1'");
    expect(podfile).toContain("target 'TestApp' do");
  });

  it('still writes the existing include flags', async () => {
    const podfile = await runAndGetLegacyWrite(base);
    expect(podfile).toContain("ENV['KLAVIYO_INCLUDE_LOCATION']");
    expect(podfile).toContain("ENV['KLAVIYO_INCLUDE_FORMS']");
  });

  it('replaces the block on a re-run instead of adding a second copy', async () => {
    const first = await runAndGetLegacyWrite(base);
    jest.clearAllMocks();
    const second = await runAndGetLegacyWrite(first);
    expect(count(second, BEGIN)).toBe(1);
    expect(count(second, END)).toBe(1);
    expect(count(second, KLAVIYO_SOURCE)).toBe(1);
    expect(count(second, CDN_SOURCE)).toBe(1);
    // A second prebuild is a no-op for the Podfile text.
    expect(second).toBe(first);
  });

  it('removes a stale block from an older run before writing the current one', async () => {
    const stale = `${BEGIN}\nsource 'https://example.com/old.git'\n${END}\n${base}`;
    const podfile = await runAndGetLegacyWrite(stale);
    expect(podfile).not.toContain('example.com/old.git');
    expect(count(podfile, BEGIN)).toBe(1);
  });
});
