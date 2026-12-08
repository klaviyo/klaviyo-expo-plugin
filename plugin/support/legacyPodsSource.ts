import * as fs from 'fs';
import * as path from 'path';

/**
 * The CocoaPods source for native iOS SDK releases after 5.6.0.
 *
 * CocoaPods trunk is read-only and stopped at 5.6.0, so later releases are served from the `Specs/`
 * folder of klaviyo-swift-sdk, until the May 2027 release.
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
  const fromVariable = podspec.match(/^[ \t]*klaviyo_swift_version[ \t]*=[ \t]*["']([^"']+)["']/m);
  const fromDependency = podspec.match(/^[ \t]*s\.dependency[ \t]+["']KlaviyoSwift["'][ \t]*,[ \t]*["']([^"']+)["']/m);
  const raw = fromVariable?.[1] ?? fromDependency?.[1];
  const version = raw?.match(/(\d+)\.(\d+)\.(\d+)/);
  return version ? `${version[1]}.${version[2]}.${version[3]}` : undefined;
}

/**
 * Finds the installed klaviyo-react-native-sdk the way Node resolves a package (this directory's
 * node_modules, then each parent's, so a hoisted monorepo install is found) and reads its pinned
 * native iOS SDK version. Returns undefined when the package or a version cannot be found.
 */
export function readNativeSdkVersion(projectRoot: string): string | undefined {
  let dir = projectRoot;
  for (;;) {
    const podspec = path.join(dir, 'node_modules', 'klaviyo-react-native-sdk', 'klaviyo-react-native-sdk.podspec');
    try {
      if (fs.existsSync(podspec)) {
        return parseNativeSdkVersion(fs.readFileSync(podspec, 'utf8'));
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
