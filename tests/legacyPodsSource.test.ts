/**
 * Covers how the plugin decides whether the Podfile needs Klaviyo's CocoaPods source.
 *
 * CocoaPods trunk stopped at native iOS SDK 5.6.0, so only a klaviyo-react-native-sdk that pins a newer
 * native version needs the source. Older releases pin exact versions up to 5.6.0 and resolve from trunk.
 */
import * as fs from 'fs';
import {
  DEFAULT_LEGACY_PODS_SOURCE,
  nativeSdkIncludesInbox,
  needsLegacyPodsSource,
  parseNativeSdkRequirement,
  parseNativeSdkVersion,
  readNativeSdkVersion,
  resolveExtensionPodPin,
  resolveLegacyPodsSource
} from '../plugin/support/legacyPodsSource';

// tests/setup.ts replaces these fs functions with jest mocks.
const existsSync = fs.existsSync as unknown as jest.Mock;
const readFileSync = fs.readFileSync as unknown as jest.Mock;

const RN_28 = `
  klaviyo_swift_version = "5.7.0"
  s.dependency "KlaviyoSwift", klaviyo_swift_version
`;
const RN_27 = `
  s.dependency "React-Core"
  s.dependency "KlaviyoSwift", "5.6.0"
  s.dependency "KlaviyoLocation", "5.6.0"
`;

/** Serves one podspec at <dir>/node_modules/klaviyo-react-native-sdk/klaviyo-react-native-sdk.podspec. */
function installPodspec(dir: string, content: string) {
  const file = `${dir}/node_modules/klaviyo-react-native-sdk/klaviyo-react-native-sdk.podspec`;
  existsSync.mockImplementation((p: string) => p === file);
  readFileSync.mockImplementation((p: string) => {
    if (p === file) return content;
    throw new Error(`unexpected read: ${p}`);
  });
}

describe('parseNativeSdkVersion', () => {
  it('reads the klaviyo_swift_version variable (2.8.0 and later)', () => {
    expect(parseNativeSdkVersion(RN_28)).toBe('5.7.0');
  });

  it('reads an exact dependency pin (earlier releases)', () => {
    expect(parseNativeSdkVersion(RN_27)).toBe('5.6.0');
  });

  it('reads the version out of a requirement or a branch name', () => {
    expect(parseNativeSdkVersion('s.dependency "KlaviyoSwift", "~> 5.2.1"')).toBe('5.2.1');
    expect(parseNativeSdkVersion('klaviyo_swift_version = "rel/5.7.0"')).toBe('5.7.0');
  });

  it('drops a prerelease suffix', () => {
    expect(parseNativeSdkVersion('klaviyo_swift_version = "5.7.0-alpha.1"')).toBe('5.7.0');
  });

  it('ignores a commented-out line and returns undefined when there is no version number', () => {
    expect(parseNativeSdkVersion('# klaviyo_swift_version = "5.7.0"')).toBeUndefined();
    expect(parseNativeSdkVersion('klaviyo_swift_version = "main"')).toBeUndefined();
    expect(parseNativeSdkVersion('')).toBeUndefined();
  });
});

describe('needsLegacyPodsSource', () => {
  it.each(['5.7.0', '5.6.1', '5.10.0', '6.0.0'])('needs the source for %s', (version) => {
    expect(needsLegacyPodsSource(version)).toBe(true);
  });

  it.each(['5.6.0', '5.5.1', '5.0.0', '4.9.9'])('does not need it for %s', (version) => {
    expect(needsLegacyPodsSource(version)).toBe(false);
  });

  it('assumes it is needed when the version is unknown', () => {
    expect(needsLegacyPodsSource(undefined)).toBe(true);
  });
});

describe('readNativeSdkVersion', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the podspec in the project node_modules', () => {
    installPodspec('/work/app', RN_27);
    expect(readNativeSdkVersion('/work/app')).toBe('5.6.0');
  });

  it('finds a hoisted install in a parent directory (monorepo)', () => {
    installPodspec('/work', RN_28);
    expect(readNativeSdkVersion('/work/apps/mobile')).toBe('5.7.0');
  });

  it('returns undefined when the SDK is not installed', () => {
    existsSync.mockReturnValue(false);
    expect(readNativeSdkVersion('/work/app')).toBeUndefined();
  });

  it('returns undefined instead of throwing when the podspec cannot be read', () => {
    existsSync.mockReturnValue(true);
    readFileSync.mockImplementation(() => {
      throw new Error('EACCES');
    });
    expect(readNativeSdkVersion('/work/app')).toBeUndefined();
  });
});

describe('resolveLegacyPodsSource', () => {
  beforeEach(() => jest.clearAllMocks());

  it('adds the default source when the installed SDK pins a version trunk does not have', () => {
    installPodspec('/work/app', RN_28);
    expect(resolveLegacyPodsSource('/work/app').url).toBe(DEFAULT_LEGACY_PODS_SOURCE);
  });

  it('leaves it out when the installed SDK pins 5.6.0 or earlier', () => {
    installPodspec('/work/app', RN_27);
    const decision = resolveLegacyPodsSource('/work/app');
    expect(decision.url).toBeUndefined();
    expect(decision.reason).toContain('5.6.0');
  });

  it('adds it when the SDK is missing or unreadable, so a needed source is never skipped', () => {
    existsSync.mockReturnValue(false);
    expect(resolveLegacyPodsSource('/work/app').url).toBe(DEFAULT_LEGACY_PODS_SOURCE);
  });
});

describe('parseNativeSdkRequirement', () => {
  it('returns the string exactly as the podspec writes it', () => {
    expect(parseNativeSdkRequirement(RN_28)).toBe('5.7.0');
    expect(parseNativeSdkRequirement(RN_27)).toBe('5.6.0');
    expect(parseNativeSdkRequirement('klaviyo_swift_version = "rel/5.7.0"')).toBe('rel/5.7.0');
    expect(parseNativeSdkRequirement('s.dependency "KlaviyoSwift", "~> 5.2.1"')).toBe('~> 5.2.1');
  });

  it('returns undefined when there is no pin to read', () => {
    expect(parseNativeSdkRequirement('s.dependency "KlaviyoSwift" ##, "5.6.0"')).toBeUndefined();
  });
});

describe('resolveExtensionPodPin', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['2.8.0 shape', RN_28, '5.7.0'],
    ['earlier shape', RN_27, '5.6.0'],
    ['a prerelease', 'klaviyo_swift_version = "5.8.0-beta.1"', '5.8.0-beta.1']
  ])('pins to an exact release (%s)', (_name, podspec, expected) => {
    installPodspec('/work/app', podspec);
    expect(resolveExtensionPodPin('/work/app')).toBe(expected);
  });

  it.each([
    ['a branch', 'klaviyo_swift_version = "rel/5.7.0"'],
    ['a range', 's.dependency "KlaviyoSwift", "~> 5.2.1"'],
    ['a commit', 'klaviyo_swift_version = "3e975519"'],
    ['an unpinned dependency', 's.dependency "KlaviyoSwift" ##, "5.6.0"']
  ])('does not pin to %s', (_name, podspec) => {
    installPodspec('/work/app', podspec);
    expect(resolveExtensionPodPin('/work/app')).toBeUndefined();
  });

  it('finds a hoisted install in a parent directory (monorepo)', () => {
    installPodspec('/work', RN_28);
    expect(resolveExtensionPodPin('/work/apps/mobile')).toBe('5.7.0');
  });

  it('does not pin when the SDK is not installed or cannot be read', () => {
    existsSync.mockReturnValue(false);
    expect(resolveExtensionPodPin('/work/app')).toBeUndefined();
    existsSync.mockReturnValue(true);
    readFileSync.mockImplementation(() => {
      throw new Error('EACCES');
    });
    expect(resolveExtensionPodPin('/work/app')).toBeUndefined();
  });
});

describe('nativeSdkIncludesInbox', () => {
  it.each(['5.8.0', '5.8.1', '5.9.0', '6.0.0', '10.0.0'])('is true for %s, which includes Mobile Inbox', (version) => {
    expect(nativeSdkIncludesInbox(version)).toBe(true);
  });

  it.each(['5.7.0', '5.7.9', '5.6.0', '5.0.0', '4.9.9'])('is false for %s, which predates it', (version) => {
    expect(nativeSdkIncludesInbox(version)).toBe(false);
  });

  it('is true when the version is unknown, because a warning would be a guess', () => {
    expect(nativeSdkIncludesInbox(undefined)).toBe(true);
  });
});
