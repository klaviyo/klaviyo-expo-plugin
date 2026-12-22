/**
 * The notification service extension's `pod 'KlaviyoSwiftExtension'` line.
 *
 * The extension has to run the same native iOS SDK version as the app, which gets the exact version
 * klaviyo-react-native-sdk pins. An unversioned extension pod resolves to the newest version in the
 * Klaviyo source instead, so it drifts ahead as releases are published. When the plugin can read the
 * RN SDK's exact version it pins the extension pod to it, and marks the line so a later prebuild
 * knows the line is the plugin's to update.
 *
 * Part of the legacy CocoaPods path, removed at the May 2027 sunset (MAGE-1879). Grep MAGE-1879 for the other pieces.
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
 *   - A line the plugin pinned: moved to the current pin. If there is no exact version to pin to now
 *     (the podspec can't be read, or doesn't pin an exact one), left as written, with a warning, because the
 *     right version is unknown.
 *   - The bare unversioned line earlier plugin versions wrote: pinned, when a pin is known.
 *   - Anything else, such as a version or option the consumer chose: left alone.
 */
export function updateExtensionPod(block: string, pin?: string): ExtensionPodUpdate {
  const managed = block.match(MANAGED_LINE);
  if (managed) {
    if (!pin) {
      return {
        block,
        warning:
          'Could not find an exact native iOS SDK version in the klaviyo-react-native-sdk podspec, so the ' +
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

/**
 * Trailing comment on the `pod 'KlaviyoInboxExtension'` line the plugin wrote and owns. Always written, pinned
 * or not, unlike the extension pod's marker, so turning Mobile Inbox off removes only the plugin's own line and a
 * line the consumer added is never touched.
 */
export const INBOX_EXTENSION_POD_MARKER = '# @klaviyo-inbox-extension-pin';

/** The Mobile Inbox extension pod line to write: marked, and pinned when a version is known. */
export function inboxExtensionPodDeclaration(pin?: string): string {
  return pin
    ? `pod 'KlaviyoInboxExtension', '${pin}' ${INBOX_EXTENSION_POD_MARKER}`
    : `pod 'KlaviyoInboxExtension' ${INBOX_EXTENSION_POD_MARKER}`;
}

// A line the plugin wrote, with its trailing newline so removing it leaves no blank line behind.
const INBOX_MANAGED_LINE = new RegExp(
  `^([ \\t]*)pod[ \\t]+['"]KlaviyoInboxExtension['"][^\\n]*${INBOX_EXTENSION_POD_MARKER}[^\\n]*(?:\\r?\\n)?`,
  'm'
);
// Any KlaviyoInboxExtension pod line, including one the consumer wrote. A commented-out line never matches.
const INBOX_ANY_LINE = /^[ \t]*pod[ \t]+['"]KlaviyoInboxExtension['"]/m;
const SWIFT_EXTENSION_LINE = /^([ \t]*)pod[ \t]+['"]KlaviyoSwiftExtension['"][^\n]*(?:\r?\n)?/m;

/**
 * Brings the extension target's block in line with ios.inboxEnabled:
 *
 *   - On and no line yet: adds the marked line under the KlaviyoSwiftExtension pod.
 *   - On and a line the plugin wrote: moved to the current pin. With no exact version to pin to now, left as
 *     written, with a warning if it holds a version, because the right one is unknown.
 *   - On and a line the consumer wrote: left alone.
 *   - Off: removes a line the plugin wrote, and nothing else.
 */
export function updateInboxExtensionPod(block: string, enabled: boolean, pin?: string): ExtensionPodUpdate {
  const managed = block.match(INBOX_MANAGED_LINE);

  if (!enabled) {
    if (!managed) return { block };
    return {
      block: block.replace(INBOX_MANAGED_LINE, ''),
      note: 'Removed the KlaviyoInboxExtension pod (ios.inboxEnabled is off)'
    };
  }

  if (managed) {
    const newline = managed[0].match(/\r?\n$/)?.[0] ?? '';
    const line = `${managed[1]}${inboxExtensionPodDeclaration(pin)}${newline}`;
    if (managed[0] === line) return { block };
    if (!pin && /,[ \t]*['"]/.test(managed[0])) {
      return {
        block,
        warning:
          'Could not find an exact native iOS SDK version in the klaviyo-react-native-sdk podspec, so the ' +
          `KlaviyoInboxExtension pod was left at the version the plugin pinned earlier. ${INBOX_EXTENSION_POD_MARKER} marks the line.`
      };
    }
    return {
      block: block.replace(INBOX_MANAGED_LINE, () => line),
      note: pin ? `Moved the KlaviyoInboxExtension pod pin to ${pin}` : 'Unpinned the KlaviyoInboxExtension pod'
    };
  }

  if (INBOX_ANY_LINE.test(block)) return { block };

  const swift = block.match(SWIFT_EXTENSION_LINE);
  if (!swift) {
    return {
      block,
      warning:
        'ios.inboxEnabled is true but the notification service extension target declares no KlaviyoSwiftExtension pod ' +
        `to add the Inbox pod after. Add ${inboxExtensionPodDeclaration(pin)} to the target so Mobile Inbox captures pushes.`
    };
  }
  // A trailing comma (optionally followed by a comment) means the pod continues on the next line, so inserting
  // after this line would split the statement and break the Podfile.
  if (/,[ \t]*(#[^\n]*)?\r?\n?$/.test(swift[0])) {
    return {
      block,
      warning:
        'ios.inboxEnabled is true but the KlaviyoSwiftExtension pod in the notification service extension target spans ' +
        `more than one line, so the Inbox pod was not added. Add ${inboxExtensionPodDeclaration(pin)} to the target yourself.`
    };
  }
  const eol = swift[0].match(/\r?\n$/)?.[0] ?? '\n';
  const swiftLine = swift[0].endsWith('\n') ? swift[0] : `${swift[0]}${eol}`;
  return {
    block: block.replace(SWIFT_EXTENSION_LINE, () => `${swiftLine}${swift[1]}${inboxExtensionPodDeclaration(pin)}${eol}`),
    note: pin ? `Added the KlaviyoInboxExtension pod, pinned to ${pin}` : 'Added the KlaviyoInboxExtension pod'
  };
}
