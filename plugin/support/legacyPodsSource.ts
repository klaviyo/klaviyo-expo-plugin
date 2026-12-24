import * as fs from 'fs';
import * as path from 'path';

/**
 * The CocoaPods source for native iOS SDK releases after 5.6.0.
 *
 * CocoaPods trunk is read-only and stopped at 5.6.0, so later releases are served from the `Specs/`
 * folder of klaviyo-swift-sdk, until the May 2027 release.
 *
 * Part of the legacy CocoaPods path, removed at the May 2027 sunset (MAGE-1879). Grep MAGE-1879 for the other pieces.
 */
export const DEFAULT_LEGACY_PODS_SOURCE = 'https://github.com/klaviyo/klaviyo-swift-sdk.git';

/** The last native iOS SDK version on CocoaPods trunk. Anything newer needs the Klaviyo source. */
const LAST_TRUNK_VERSION: readonly [number, number, number] = [5, 6, 0];

/**
 * Reads the native iOS SDK version a klaviyo-react-native-sdk podspec pins.
 *
 * Handles both shapes the SDK has used:
 *   - klaviyo_swift_version = "5.7.0"          (2.8.0 and later, shared by the dependency lines)
 *   - s.dependency "KlaviyoSwift", "5.6.0"     (earlier releases)
 * A requirement such as "~> 5.2.1" or a branch such as "rel/5.7.0" yields the version number it
 * contains. Returns undefined when there is no version number to read.
 */
export function parseNativeSdkVersion(podspec: string): string | undefined {
  const raw = parseNativeSdkRequirement(podspec);
  const version = raw?.match(/(\d+)\.(\d+)\.(\d+)/);
  return version ? `${version[1]}.${version[2]}.${version[3]}` : undefined;
}

/**
 * The string a klaviyo-react-native-sdk podspec gives for the native iOS SDK, exactly as written:
 * "5.7.0", "~> 5.2.1" or a branch such as "rel/5.7.0". Handles the same two shapes as
 * parseNativeSdkVersion. Returns undefined when neither is present.
 */
export function parseNativeSdkRequirement(podspec: string): string | undefined {
  const fromVariable = podspec.match(/^[ \t]*klaviyo_swift_version[ \t]*=[ \t]*["']([^"']+)["']/m);
  const fromDependency = podspec.match(/^[ \t]*s\.dependency[ \t]+["']KlaviyoSwift["'][ \t]*,[ \t]*["']([^"']+)["']/m);
  return fromVariable?.[1] ?? fromDependency?.[1];
}

/**
 * Finds the installed klaviyo-react-native-sdk the way Node resolves a package (this directory's
 * node_modules, then each parent's, so a hoisted monorepo install is found) and returns its
 * podspec text. Returns undefined when the package cannot be found or read.
 */
function readNativeSdkPodspec(projectRoot: string): string | undefined {
  let dir = projectRoot;
  for (;;) {
    const podspec = path.join(dir, 'node_modules', 'klaviyo-react-native-sdk', 'klaviyo-react-native-sdk.podspec');
    try {
      if (fs.existsSync(podspec)) {
        return fs.readFileSync(podspec, 'utf8');
      }
    } catch {
      return undefined;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

/**
 * Reads the native iOS SDK version the installed klaviyo-react-native-sdk pins. Returns undefined
 * when the package or a version cannot be found.
 */
export function readNativeSdkVersion(projectRoot: string): string | undefined {
  const podspec = readNativeSdkPodspec(projectRoot);
  return podspec === undefined ? undefined : parseNativeSdkVersion(podspec);
}

/** A released version, with an optional prerelease suffix: "5.7.0" or "5.8.0-beta.1". */
const EXACT_VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/;

/**
 * The exact native iOS SDK version to pin the notification service extension pod to, so it matches
 * the app. This is the version klaviyo-react-native-sdk pins, only when that is an exact release.
 * A branch ("rel/5.7.0"), a range ("~> 5.2.1") or an unreadable podspec gives undefined, and the
 * extension pod then stays unversioned.
 */
export function resolveExtensionPodPin(projectRoot: string): string | undefined {
  const podspec = readNativeSdkPodspec(projectRoot);
  const raw = podspec === undefined ? undefined : parseNativeSdkRequirement(podspec);
  return raw !== undefined && EXACT_VERSION.test(raw) ? raw : undefined;
}

/**
 * True when a native SDK version is newer than the last one on CocoaPods trunk. An unknown version
 * counts as needing the source: leaving the lines out would then fail the install loudly with
 * "None of your spec sources contain a spec", while an unneeded source line only adds a clone.
 */
export function needsLegacyPodsSource(version: string | undefined): boolean {
  if (!version) return true;
  const parts = version.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (parts[i] !== LAST_TRUNK_VERSION[i]) return parts[i] > LAST_TRUNK_VERSION[i];
  }
  return false;
}

/** The first native iOS SDK version that includes Mobile Inbox. */
const FIRST_INBOX_VERSION: readonly [number, number, number] = [5, 8, 0];

/**
 * True when a native iOS SDK version includes Mobile Inbox. An unknown version counts as including it,
 * because a warning about a version we could not read would be a guess.
 */
export function nativeSdkIncludesInbox(version: string | undefined): boolean {
  if (!version) return true;
  const parts = version.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (parts[i] !== FIRST_INBOX_VERSION[i]) return parts[i] > FIRST_INBOX_VERSION[i];
  }
  return true;
}

export interface LegacyPodsSourceDecision {
  /** The Klaviyo source URL to write, or undefined to write no Klaviyo source. */
  url: string | undefined;
  /** One line for the prebuild log. */
  reason: string;
}

/**
 * Decides whether the Podfile gets the Klaviyo CocoaPods source: only when the installed
 * klaviyo-react-native-sdk pins a native version newer than 5.6.0, or its version cannot be read.
 */
export function resolveLegacyPodsSource(projectRoot: string): LegacyPodsSourceDecision {
  const version = readNativeSdkVersion(projectRoot);
  if (needsLegacyPodsSource(version)) {
    return {
      url: DEFAULT_LEGACY_PODS_SOURCE,
      reason: version
        ? `klaviyo-react-native-sdk pins native iOS SDK ${version}, which is not on CocoaPods trunk`
        : 'the native iOS SDK version klaviyo-react-native-sdk pins could not be read'
    };
  }
  return {
    url: undefined,
    reason: `klaviyo-react-native-sdk pins native iOS SDK ${version}, which CocoaPods trunk serves`
  };
}
