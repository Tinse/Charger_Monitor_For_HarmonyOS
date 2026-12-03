import { preferences } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';

// The user's opt-in is separate from OS permission and never stores location data.
export class MapLocationSettings {
  private static readonly STORE_NAME = 'map_location_settings';
  private static readonly KEY_ENABLED = 'live_location_enabled';

  static async load(context: common.UIAbilityContext): Promise<boolean> {
    const store = await preferences.getPreferences(context, MapLocationSettings.STORE_NAME);
    const enabled = await store.get(MapLocationSettings.KEY_ENABLED, false);
    return enabled === true;
  }

  static async save(context: common.UIAbilityContext, enabled: boolean, previous: boolean): Promise<void> {
    let store: preferences.Preferences | undefined;
    try {
      store = await preferences.getPreferences(context, MapLocationSettings.STORE_NAME);
      await store.put(MapLocationSettings.KEY_ENABLED, enabled);
      await store.flush();
    } catch (error) {
      if (store) {
        // put can update the shared cache before rejecting. Restore it before any later flush.
        try {
          await store.put(MapLocationSettings.KEY_ENABLED, previous);
          await store.flush();
        } catch (rollbackError) {
          console.error('Failed to restore map location preference:', rollbackError);
        }
      }
      throw new Error('实时定位设置保存失败');
    }
  }
}
