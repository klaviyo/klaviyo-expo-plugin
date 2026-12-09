/**
 * The notification service extension's `pod 'KlaviyoSwiftExtension'` line.
 *
 * The extension has to run the same native iOS SDK version as the app, which gets the exact version
 * klaviyo-react-native-sdk pins. An unversioned extension pod resolves to the newest version in the
 * Klaviyo source instead, so it drifts ahead as releases are published. When the plugin can read the
 * RN SDK's exact version it pins the extension pod to it, and marks the line so a later prebuild
 * knows the line is the plugin's to update.
 */

/** Trailing comment on a line the plugin wrote and owns. */
export const EXTENSION_POD_MARKER = '# @klaviyo-extension-pin';

/** The pod line to write: pinned and marked when a version is known, otherwise unversioned. */
export function extensionPodDeclaration(pin?: string): string {
  return pin ? `pod 'KlaviyoSwiftExtension', '${pin}' ${EXTENSION_POD_MARKER}` : "pod 'KlaviyoSwiftExtension'";
}

// A line the plugin wrote with a pin. Anchored to the line start, so a commented-out line never matches.
const MANAGED_LINE = new RegExp(`^([ \\t]*)pod[ \\t]+['"]KlaviyoSwiftExtension['"][^\\n]*${EXTENSION_POD_MARKER}[^\\n]*$`, 'm');
// The unversioned line earlier plugin versions wrote: nothing after the pod name, not even a comment.
const BARE_LINE = /^([ \t]*)pod[ \t]+['"]KlaviyoSwiftExtension['"][ \t]*(?=\r?$)/m;

export interface ExtensionPodUpdate {
  /** The extension target's block, with the pod line updated when it was the plugin's. */
  block: string;
  /** What changed, for the prebuild log. */
  note?: string;
  /** Something the consumer should know. */
  warning?: string;
}

/**
 * Updates the pod line inside the extension target's block of an existing Podfile.
 *
 *   - A line the plugin pinned: moved to the current pin. If klaviyo-react-native-sdk now pins a
 *     range or a branch (readable, but nothing exact to follow), the plugin's version is removed,
 *     as for a fresh target. If the podspec can't be read, the line is left as written with a
 *     warning, because the right version is unknown.
 *   - The bare unversioned line earlier plugin versions wrote: pinned, when a pin is known.
 *   - Anything else, such as a version or option the consumer chose: left alone.
 */
export function updateExtensionPod(block: string, pin?: string, readable = false): ExtensionPodUpdate {
  const managed = block.match(MANAGED_LINE);
  if (managed) {
    if (!pin && readable) {
      return {
        block: block.replace(MANAGED_LINE, () => `${managed[1]}${extensionPodDeclaration()}`),
        note: 'Removed the KlaviyoSwiftExtension pod pin, because klaviyo-react-native-sdk no longer pins an exact native version'
      };
    }
    if (!pin) {
      return {
        block,
        warning:
          'Could not read the native iOS SDK version klaviyo-react-native-sdk pins, so the ' +
          `KlaviyoSwiftExtension pod was left at the version the plugin pinned earlier. ${EXTENSION_POD_MARKER} marks the line.`
      };
    }
    const line = `${managed[1]}${extensionPodDeclaration(pin)}`;
    if (managed[0] === line) return { block };
    return {
      block: block.replace(MANAGED_LINE, () => line),
      note: `Moved the KlaviyoSwiftExtension pod pin to ${pin}`
    };
  }

  const bare = block.match(BARE_LINE);
  if (bare && pin) {
    return {
      block: block.replace(BARE_LINE, () => `${bare[1]}${extensionPodDeclaration(pin)}`),
      note: `Pinned the KlaviyoSwiftExtension pod to ${pin}`
    };
  }

  return { block };
}
