# Expo Plugin Migration Guide

This guide outlines how to migrate when upgrading to newer versions of the Klaviyo Expo plugin.

## Migrating to v1.2.0

### iOS: the plugin adds Klaviyo's CocoaPods source

`klaviyo-react-native-sdk` 2.8.0 needs native iOS SDK 5.7.0, and CocoaPods trunk stopped at 5.6.0.
Releases after it are served from the `Specs/` folder of
[klaviyo-swift-sdk](https://github.com/klaviyo/klaviyo-swift-sdk), as a CocoaPods source, until the
May 2027 release. Plugin 1.2.0 writes that source for you. After you upgrade the plugin and the RN
SDK, run `npx expo prebuild` again. It adds this block at the top of `ios/Podfile`:

```ruby
# @klaviyo-legacy-pods begin
source 'https://github.com/klaviyo/klaviyo-swift-sdk.git'
source 'https://cdn.cocoapods.org/'
# @klaviyo-legacy-pods end
```

- If your Podfile already declares `source` lines, only the Klaviyo line is added, above yours.
- The plugin also pins `pod 'KlaviyoSwiftExtension'` to the native version the RN SDK pins, so the
  extension matches the app. A line you set yourself is left as it is.
- If `pod install` can't find a version that was published recently, run `pod install --repo-update`.
- Apps on `klaviyo-react-native-sdk` 2.7.0 or earlier pin native 5.6.0 or older, which trunk serves,
  and need nothing.

**If you can't upgrade the plugin yet:** the plugin's peer range allows `klaviyo-react-native-sdk`
2.8.0, so an app on plugin 1.1.x can pick it up with a normal `npm update`. Its `pod install` then
fails with `None of your spec sources contain a spec satisfying the dependency: KlaviyoSwift`. Add
the two `source` lines above to the top of `ios/Podfile` yourself, or stay on RN SDK 2.7.0 until you
upgrade the plugin.

See [Native iOS SDK source](./README.md#native-ios-sdk-source) in the README.

## Migrating to v1.1.1

### `klaviyo-react-native-sdk` is now a peer dependency

The plugin now declares `klaviyo-react-native-sdk` `^2.5.0` as a required peer dependency. You
already install it yourself, so nothing changes for apps on 2.5.0 or later. If your app depends on
an older version, npm 7+ stops the install with an `ERESOLVE` error (Yarn and pnpm print a peer
dependency warning). Upgrade it:

```bash
npm install klaviyo-react-native-sdk@^2.5.0
```

### iOS geofencing: set the location purpose strings

No plugin behavior changes here. The plugin has never written `NSLocation*UsageDescription` keys,
and the README now says so. If `ios.geofencingEnabled` is `true`, make sure your app sets both
`NSLocationWhenInUseUsageDescription` and `NSLocationAlwaysAndWhenInUseUsageDescription`, either
through the `expo-location` config plugin or `ios.infoPlist`:

```js
["expo-location", {
  "locationWhenInUsePermission": "We use your location to show offers for stores near you.",
  "locationAlwaysAndWhenInUsePermission": "We use your location in the background to notify you about offers when you are near one of our stores."
}]
```

See [iOS location purpose strings](./README.md#ios-location-purpose-strings-required) in the README.

## Migrating to v1.1.0

### Expo SDK 57: `expo prebuild` erases the native folders

No plugin props change in v1.1.0, but two plugin behaviours do change on iOS - see the two
sections below. The first change is Expo's, not ours. From Expo SDK 57, `npx expo prebuild`
deletes the `ios/` and `android/` folders and generates them again on every run, where it used to
write on top of whatever was already there. It preserves nothing. Not gitignored files, not
`Pods/`, not your `.xcworkspace`.

**If you keep hand-written native code, a checked-in `ios/` or `android/` folder, or anything else
the plugin does not generate**, pass `--no-clean` to get the previous additive behavior:

```bash
npx expo prebuild --no-clean
```

### iOS: the plugin no longer writes version keys into your app's `Info.plist`

Previously this plugin set `CFBundleShortVersionString` and `CFBundleVersion` in the **host app's**
`Info.plist` while configuring remote notifications. It no longer does.

Nothing is lost: Expo's own `withVersion` and `withBuildNumber` mods already set both keys from your
`version` and `ios.buildNumber`, and they run in the same prebuild. The plugin was overwriting values
Expo had just written, which meant a plugin-ordering change could silently alter your app's version.

**What to check.** Your app's version or build number may have depended on this plugin writing
them, for example if `version` is absent from your Expo config, or a custom config plugin ran
after this one and relied on the values being present. In that case, set them explicitly:

```js
{
  "version": "1.2.3",
  "ios": { "buildNumber": "42" }
}
```

The Notification Service Extension is unaffected: it still receives the host app's version, so the
NSE and the app continue to report matching versions.

## Migrating to v1.0.0

### `android.openTracking` removed

The `openTracking` prop has been removed. It generated push-handling code into your `MainActivity`;
the native Klaviyo SDK now tracks notification opens itself, so no Activity code is needed. Its
replacement is `android.automaticPushOpenTracking`.

> **⚠️ Important:** This requires `klaviyo-react-native-sdk` version **2.5.0 or higher**. Open
> tracking is now driven by a manifest flag that only the native Android SDK bundled with 2.5.0+
> reads. On older versions that flag is ignored, and because the `MainActivity` code generation is
> gone, Android open tracking stops silently after a clean prebuild. Upgrade both together:
> ```bash
> npm install klaviyo-react-native-sdk@^2.5.0
> ```

**Once you are on 2.5.0+, most apps only need to delete the old property.** Both it and its
replacement default to `true`, so open tracking keeps working exactly as before. Leaving
`openTracking` in place fails the build with a message pointing at this guide.

**Before (v0.x):**

```js
["klaviyo-expo-plugin", {
  "android": { "openTracking": true }
}]
```

**After (v1.0.0+):**

```js
["klaviyo-expo-plugin", {
  "android": {}
}]
```

**If you previously set `openTracking: false`**, you now have to opt out explicitly. Omitting the
new property enables tracking rather than disabling it:

```js
["klaviyo-expo-plugin", {
  "android": { "automaticPushOpenTracking": false }
}]
```

> **Note:** If your `MainActivity` still contains `// @generated begin klaviyo-` blocks from a
> previous prebuild, run `expo prebuild --clean` once to regenerate clean native files.

### iOS: nothing to migrate

iOS push opens are already tracked automatically and always have been, so there is no
`ios.automaticPushOpenTracking` prop and nothing changes on iOS in v1.0.0.

Avoid setting the native `klaviyo_automatic_push_open_tracking` Info.plist key by hand. It adds no
tracking you do not already have, and it can override the foreground presentation options your app
returns from `setNotificationHandler` in `expo-notifications`. We may expose it as a prop in a
future release.

## Migrating to v0.3.0

### Version and build number (iOS)

The plugin no longer reads `projectVersion` or `marketingVersion` from the Klaviyo plugin options. Version and build number are taken from Expo’s app config instead.

**Old (plugin options):**

```js
plugins: [
  [
    'klaviyo-expo-plugin',
    {
      ios: {
        projectVersion: '3',
        marketingVersion: '0.3.0',
        // ...
      },
    },
  ],
],
```

**New (Expo config):**

```js
{
  version: '0.3.0',
  ios: {
    buildNumber: '3',
    // ...
  },
  "plugins": [
    [
      "klaviyo-expo-plugin",
      {
        "ios": {
           /* remove projectVersion and marketingVersion */ 
        } 
      }
    ],
  ],
}
```

Use top-level `version` for the marketing version (CFBundleShortVersionString) and `ios.buildNumber` for the build number (CFBundleVersion). Expo applies these to the main app. The plugin reads the same values and applies them to the Notification Service Extension, so the two stay in step.

### Optional module toggles (Android & iOS)

The plugin now supports toggling the **Location** (geofencing) and **Forms** (in-app forms) native SDK modules on each platform. These control whether the full module is included or replaced with a lightweight no-op stub.

| Setting | Platform | Default | What it controls |
|---------|----------|---------|------------------|
| `android.geofencingEnabled` | Android | `false` | `klaviyoIncludeLocation` gradle property |
| `android.formsEnabled` | Android | `true` | `klaviyoIncludeForms` gradle property |
| `ios.geofencingEnabled` | iOS | `false` | `KLAVIYO_INCLUDE_LOCATION` Podfile ENV var |
| `ios.formsEnabled` | iOS | `true` | `KLAVIYO_INCLUDE_FORMS` Podfile ENV var |

> **Breaking change (Android):** The location module is now **excluded by default** on Android. Previously, the full location module (including Google Play Services Location and location permissions) was always bundled. If your app uses Klaviyo geofencing, you must now explicitly enable it:
>
> ```js
> ["klaviyo-expo-plugin", {
>   "android": { "geofencingEnabled": true },
>   "ios": { "geofencingEnabled": true }
> }]
> ```

Forms is included by default on both platforms. To exclude it (reduces binary size by omitting the WebView-based form rendering engine):

```js
["klaviyo-expo-plugin", {
  "android": { "formsEnabled": false },
  "ios": { "formsEnabled": false }
}]
```

When a module is excluded, any calls to its API methods will log an error and no-op silently — no crashes.

#### iOS geofencing internals change

The iOS geofencing toggle no longer injects `s.dependency 'KlaviyoLocation'` directly into the plugin's podspec. Instead, it sets Podfile ENV vars (`KLAVIYO_INCLUDE_LOCATION`, `KLAVIYO_INCLUDE_FORMS`) that the RN SDK's own podspec reads to conditionally include dependencies. This is not a user-facing change, but if you had any custom Podfile logic referencing `KlaviyoLocation` in the Expo plugin's podspec, it will no longer be there.

#### Deprecated gradle property

The old `klaviyoIncludeLocationPermissions` gradle property is automatically cleaned up and replaced by `klaviyoIncludeLocation`.
