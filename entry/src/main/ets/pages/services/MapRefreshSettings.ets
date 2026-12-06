import { preferences } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';

export class MapRefreshSettings {
  static readonly OPTIONS: number[] = [5, 10, 15, 30, 60];
  static normalize(value: number): number {
    return MapRefreshSettings.OPTIONS.includes(value) ? value : 15;
  }
  static async load(context: common.UIAbilityContext): Promise<number> {
    const store = await preferences.getPreferences(context, 'map_refresh_settings');
    const value = await store.get('seconds', 15);
    return typeof value === 'number' ? MapRefreshSettings.normalize(value) : 15;
  }
  static async save(context: common.UIAbilityContext, value: number, previous: number): Promise<void> {
    const store = await preferences.getPreferences(context, 'map_refresh_settings');
    try {
      await store.put('seconds', MapRefreshSettings.normalize(value));
      await store.flush();
    } catch (_) {
      try { await store.put('seconds', MapRefreshSettings.normalize(previous)); await store.flush(); } catch (_) {}
      throw new Error('地图刷新间隔保存失败');
    }
  }
}
