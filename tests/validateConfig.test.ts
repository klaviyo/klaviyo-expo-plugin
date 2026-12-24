import { validateAndroidConfig, validateIosConfig } from '../plugin/support/validateConfig';
import { KlaviyoLog } from '../plugin/support/logger';

// Mock fs for notificationIconFilePath validation
jest.mock('fs', () => ({
  existsSync: jest.fn(() => true),
}));

jest.mock('path', () => ({
  join: jest.fn((...args) => args.join('/')),
}));

describe('validateConfig', () => {
  describe('validateAndroidConfig', () => {
    describe('geofencingEnabled', () => {
      it('accepts true', () => {
        expect(() => validateAndroidConfig({ geofencingEnabled: true })).not.toThrow();
      });

      it('accepts false', () => {
        expect(() => validateAndroidConfig({ geofencingEnabled: false })).not.toThrow();
      });

      it('accepts undefined (optional)', () => {
        expect(() => validateAndroidConfig({ geofencingEnabled: undefined })).not.toThrow();
      });

      it('accepts missing property', () => {
        expect(() => validateAndroidConfig({})).not.toThrow();
      });

      it('rejects non-boolean values', () => {
        expect(() => validateAndroidConfig({ geofencingEnabled: 'true' as any })).toThrow('Android geofencingEnabled must be a boolean');
      });

      it('rejects number values', () => {
        expect(() => validateAndroidConfig({ geofencingEnabled: 1 as any })).toThrow('Android geofencingEnabled must be a boolean');
      });
    });

    describe('formsEnabled', () => {
      it('accepts true', () => {
        expect(() => validateAndroidConfig({ formsEnabled: true })).not.toThrow();
      });

      it('accepts false', () => {
        expect(() => validateAndroidConfig({ formsEnabled: false })).not.toThrow();
      });

      it('accepts undefined (optional)', () => {
        expect(() => validateAndroidConfig({ formsEnabled: undefined })).not.toThrow();
      });

      it('accepts missing property', () => {
        expect(() => validateAndroidConfig({})).not.toThrow();
      });

      it('rejects non-boolean values', () => {
        expect(() => validateAndroidConfig({ formsEnabled: 'true' as any })).toThrow('Android formsEnabled must be a boolean');
      });

      it('rejects number values', () => {
        expect(() => validateAndroidConfig({ formsEnabled: 0 as any })).toThrow('Android formsEnabled must be a boolean');
      });
    });

    describe('inboxEnabled', () => {
      it('accepts true', () => {
        expect(() => validateAndroidConfig({ inboxEnabled: true })).not.toThrow();
      });

      it('accepts false', () => {
        expect(() => validateAndroidConfig({ inboxEnabled: false })).not.toThrow();
      });

      it('accepts undefined (optional)', () => {
        expect(() => validateAndroidConfig({ inboxEnabled: undefined })).not.toThrow();
      });

      it('accepts missing property', () => {
        expect(() => validateAndroidConfig({})).not.toThrow();
      });

      it('rejects non-boolean values', () => {
        expect(() => validateAndroidConfig({ inboxEnabled: 'true' as any })).toThrow('Android inboxEnabled must be a boolean');
      });

      it('rejects number values', () => {
        expect(() => validateAndroidConfig({ inboxEnabled: 1 as any })).toThrow('Android inboxEnabled must be a boolean');
      });
    });

    describe('automaticPushOpenTracking', () => {
      it('accepts true', () => {
        expect(() => validateAndroidConfig({ automaticPushOpenTracking: true })).not.toThrow();
      });

      it('accepts false', () => {
        expect(() => validateAndroidConfig({ automaticPushOpenTracking: false })).not.toThrow();
      });

      it('accepts undefined (optional)', () => {
        expect(() => validateAndroidConfig({ automaticPushOpenTracking: undefined })).not.toThrow();
      });

      it('rejects non-boolean values', () => {
        expect(() => validateAndroidConfig({ automaticPushOpenTracking: 'true' as unknown as boolean })).toThrow('Android automaticPushOpenTracking must be a boolean');
      });
    });

    describe('automaticPushTokenForwarding', () => {
      it('accepts true', () => {
        expect(() => validateAndroidConfig({ automaticPushTokenForwarding: true })).not.toThrow();
      });

      it('accepts false', () => {
        expect(() => validateAndroidConfig({ automaticPushTokenForwarding: false })).not.toThrow();
      });

      it('accepts undefined (optional)', () => {
        expect(() => validateAndroidConfig({ automaticPushTokenForwarding: undefined })).not.toThrow();
      });

      it('rejects non-boolean values', () => {
        expect(() => validateAndroidConfig({ automaticPushTokenForwarding: 1 as unknown as boolean })).toThrow('Android automaticPushTokenForwarding must be a boolean');
      });
    });

    describe('existing validations still work', () => {
      it('rejects invalid logLevel', () => {
        expect(() => validateAndroidConfig({ logLevel: -1 })).toThrow('Android logLevel must be an integer between 0 and 6');
      });

      it('rejects openTracking with migration error (removed in v1.0.0)', () => {
        expect(() => validateAndroidConfig({ openTracking: true } as unknown as Record<string, unknown>)).toThrow('Android openTracking was removed in v1.0.0');
      });

      it('rejects openTracking regardless of value type', () => {
        expect(() => validateAndroidConfig({ openTracking: false } as unknown as Record<string, unknown>)).toThrow('replace it with automaticPushOpenTracking: false');
      });

      it('rejects an explicitly undefined openTracking rather than ignoring it', () => {
        expect(() => validateAndroidConfig({ openTracking: undefined } as unknown as Record<string, unknown>)).toThrow('Android openTracking was removed in v1.0.0');
      });

      it('rejects invalid notificationColor', () => {
        expect(() => validateAndroidConfig({ notificationColor: 'red' })).toThrow('Android notificationColor must be a valid hex color code');
      });

      it('accepts null config', () => {
        expect(() => validateAndroidConfig(undefined)).not.toThrow();
      });
    });
  });

  describe('validateIosConfig', () => {
    describe('inboxEnabled', () => {
      afterEach(() => jest.restoreAllMocks());

      // The logger may already be a mock, so count only this feature's warnings, not every call.
      const inboxWarningsFrom = (warn: jest.SpyInstance) =>
        warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('inboxEnabled'));

      it('accepts true', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', inboxEnabled: true })).not.toThrow();
      });

      it('accepts false', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', inboxEnabled: false })).not.toThrow();
      });

      it('accepts undefined (optional)', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', inboxEnabled: undefined })).not.toThrow();
      });

      it('accepts missing property', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic' })).not.toThrow();
      });

      it('rejects non-boolean values', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', inboxEnabled: 'true' as any })).toThrow('iOS inboxEnabled must be a boolean');
      });

      it('warns, without throwing, when the notification service extension is off', () => {
        const warn = jest.spyOn(KlaviyoLog, 'warn').mockImplementation(() => undefined);
        warn.mockClear();
        expect(() =>
          validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', inboxEnabled: true, includeNotificationServiceExtension: false })
        ).not.toThrow();
        const inboxWarnings = inboxWarningsFrom(warn);
        expect(inboxWarnings).toHaveLength(1);
        expect(inboxWarnings[0]).toContain('includeNotificationServiceExtension');
      });

      it('does not warn when the notification service extension is on', () => {
        const warn = jest.spyOn(KlaviyoLog, 'warn').mockImplementation(() => undefined);
        warn.mockClear();
        validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', inboxEnabled: true, includeNotificationServiceExtension: true });
        validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', inboxEnabled: true });
        expect(inboxWarningsFrom(warn)).toHaveLength(0);
      });

      it('does not warn when Inbox is off, whatever the extension setting', () => {
        const warn = jest.spyOn(KlaviyoLog, 'warn').mockImplementation(() => undefined);
        warn.mockClear();
        validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', inboxEnabled: false, includeNotificationServiceExtension: false });
        expect(inboxWarningsFrom(warn)).toHaveLength(0);
      });
    });

    describe('geofencingEnabled', () => {
      it('accepts true', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', projectVersion: '1', marketingVersion: '1.0', geofencingEnabled: true })).not.toThrow();
      });

      it('rejects non-boolean values', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', projectVersion: '1', marketingVersion: '1.0', geofencingEnabled: 'true' as any })).toThrow('iOS geofencingEnabled must be a boolean');
      });
    });

    describe('formsEnabled', () => {
      it('accepts true', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', projectVersion: '1', marketingVersion: '1.0', formsEnabled: true })).not.toThrow();
      });

      it('accepts false', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', projectVersion: '1', marketingVersion: '1.0', formsEnabled: false })).not.toThrow();
      });

      it('accepts undefined (optional)', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', projectVersion: '1', marketingVersion: '1.0', formsEnabled: undefined })).not.toThrow();
      });

      it('accepts missing property', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', projectVersion: '1', marketingVersion: '1.0' })).not.toThrow();
      });

      it('rejects non-boolean values', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', projectVersion: '1', marketingVersion: '1.0', formsEnabled: 'true' as any })).toThrow('iOS formsEnabled must be a boolean');
      });

      it('rejects number values', () => {
        expect(() => validateIosConfig({ badgeAutoclearing: true, codeSigningStyle: 'Automatic', projectVersion: '1', marketingVersion: '1.0', formsEnabled: 0 as any })).toThrow('iOS formsEnabled must be a boolean');
      });
    });

    describe('automaticPushTokenForwarding', () => {
      it('accepts true', () => {
        expect(() => validateIosConfig({ automaticPushTokenForwarding: true })).not.toThrow();
      });

      it('accepts false', () => {
        expect(() => validateIosConfig({ automaticPushTokenForwarding: false })).not.toThrow();
      });

      it('accepts undefined (optional)', () => {
        expect(() => validateIosConfig({ automaticPushTokenForwarding: undefined })).not.toThrow();
      });

      it('rejects non-boolean values', () => {
        expect(() => validateIosConfig({ automaticPushTokenForwarding: 1 as unknown as boolean })).toThrow('iOS automaticPushTokenForwarding must be a boolean');
      });
    });
  });
});
