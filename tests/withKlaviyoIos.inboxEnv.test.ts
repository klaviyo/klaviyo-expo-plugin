/**
 * Covers the KLAVIYO_INCLUDE_INBOX flag that withKlaviyoPodfileEnvVars writes at the top of the Podfile.
 *
 * Mobile Inbox is opt-in, like the native SDKs and the React Native SDK's podspec: the flag is 'true' only
 * when ios.inboxEnabled is. The flag must be rewritten, not stacked, when prebuild runs again.
 */
import withKlaviyoIos from '../plugin/withKlaviyoIos';
import { FileManager } from '../plugin/support/fileManager';
import { createMockIosConfig, createMockIosProps } from './utils/testHelpers';

// tests/setup.ts replaces the module with jest mocks, so these are mock functions at runtime.
const fm = FileManager as unknown as Record<string, jest.Mock>;

const INBOX = /ENV\['KLAVIYO_INCLUDE_INBOX'\]\s*=\s*'([^']*)'/g;

const base = `platform :ios, '15.1'

target 'TestApp' do
  config = use_native_modules!
end
`;

/** Runs the ios mod chain and returns the Podfile write that carries the include flags. */
async function runAndGetFlagsWrite(podfileContent: string, props = createMockIosProps()): Promise<string> {
  // Each run starts with no writes recorded, so a second run in one test reads its own write.
  fm.writeFile.mockClear();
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

  const write = fm.writeFile.mock.calls
    .filter((c: unknown[]) => typeof c[0] === 'string' && c[0].endsWith('/Podfile'))
    .map((c: unknown[]) => String(c[1]))
    .find((w) => w.includes("ENV['KLAVIYO_INCLUDE_FORMS']"));
  // Asserted unconditionally: a mod that threw before writing must fail the test, not skip it.
  expect(write).toBeDefined();
  return write as string;
}

const inboxValues = (podfile: string) => Array.from(podfile.matchAll(INBOX), (m) => m[1]);

/** Only assignments that are code: at the start of a line, not inside a comment. */
const activeValues = (podfile: string, flag: string) =>
  Array.from(podfile.matchAll(new RegExp(`^[ \\t]*ENV\\['KLAVIYO_INCLUDE_${flag}'\\][ \\t]*=[ \\t]*'([^']*)'`, 'gm')), (m) => m[1]);

describe('withKlaviyoPodfileEnvVars - KLAVIYO_INCLUDE_INBOX', () => {
  beforeEach(() => jest.clearAllMocks());

  it("writes 'false' by default, because Inbox is opt-in", async () => {
    const podfile = await runAndGetFlagsWrite(base);
    expect(inboxValues(podfile)).toEqual(['false']);
  });

  it("writes 'true' when inboxEnabled is true", async () => {
    const podfile = await runAndGetFlagsWrite(base, createMockIosProps({ inboxEnabled: true }));
    expect(inboxValues(podfile)).toEqual(['true']);
  });

  it("writes 'false' when inboxEnabled is false", async () => {
    const podfile = await runAndGetFlagsWrite(base, createMockIosProps({ inboxEnabled: false }));
    expect(inboxValues(podfile)).toEqual(['false']);
  });

  it('replaces a flag an earlier prebuild wrote instead of adding a second one', async () => {
    const first = await runAndGetFlagsWrite(base, createMockIosProps({ inboxEnabled: true }));
    const second = await runAndGetFlagsWrite(first, createMockIosProps({ inboxEnabled: false }));
    expect(inboxValues(second)).toEqual(['false']);
  });

  it('writes the location and forms flags alongside it, unchanged', async () => {
    const podfile = await runAndGetFlagsWrite(base, createMockIosProps({ inboxEnabled: true, geofencingEnabled: true, formsEnabled: false }));
    expect(podfile).toContain("ENV['KLAVIYO_INCLUDE_LOCATION'] = 'true'");
    expect(podfile).toContain("ENV['KLAVIYO_INCLUDE_FORMS'] = 'false'");
    expect(inboxValues(podfile)).toEqual(['true']);
  });

  it('keeps the rest of the Podfile intact', async () => {
    const podfile = await runAndGetFlagsWrite(base, createMockIosProps({ inboxEnabled: true }));
    expect(podfile).toContain(base);
  });

  describe('what an earlier prebuild left behind', () => {
    // Matching inside a comment used to drop the comment's newline, which commented out the line after it
    // (`# target 'App' do`) and left an unmatched `end`, so `pod install` failed.
    it.each(['INBOX', 'LOCATION', 'FORMS'])('keeps a commented-out %s assignment and the line after it', async (flag) => {
      const commented = `# ENV['KLAVIYO_INCLUDE_${flag}'] = 'false'\ntarget 'App' do\nend\n`;
      const podfile = await runAndGetFlagsWrite(commented, createMockIosProps({ inboxEnabled: true }));
      expect(podfile).toContain(commented);
      expect(activeValues(podfile, flag)).toHaveLength(1);
    });

    it('still replaces an assignment that is code, even when a comment mentions it above', async () => {
      const earlier = `# ENV['KLAVIYO_INCLUDE_INBOX'] = 'false'\nENV['KLAVIYO_INCLUDE_INBOX'] = 'false'\ntarget 'App' do\nend\n`;
      const podfile = await runAndGetFlagsWrite(earlier, createMockIosProps({ inboxEnabled: true }));
      expect(podfile).toContain("# ENV['KLAVIYO_INCLUDE_INBOX'] = 'false'\ntarget 'App' do\nend\n");
      expect(activeValues(podfile, 'INBOX')).toEqual(['true']);
    });

    it('replaces an indented assignment', async () => {
      const podfile = await runAndGetFlagsWrite(`  ENV['KLAVIYO_INCLUDE_INBOX'] = 'false'\ntarget 'App' do\nend\n`, createMockIosProps({ inboxEnabled: true }));
      expect(activeValues(podfile, 'INBOX')).toEqual(['true']);
      expect(podfile).toContain("target 'App' do\nend\n");
    });

    it('replaces an assignment that ends in a Windows line ending without joining the next line to it', async () => {
      const podfile = await runAndGetFlagsWrite(`ENV['KLAVIYO_INCLUDE_INBOX'] = 'false'\r\ntarget 'App' do\r\nend\r\n`, createMockIosProps({ inboxEnabled: true }));
      expect(activeValues(podfile, 'INBOX')).toEqual(['true']);
      expect(podfile).toContain("target 'App' do\r\nend\r\n");
    });
  });
});
