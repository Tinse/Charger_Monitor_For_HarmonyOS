import { preferences } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';

export class MapOverlaySettings {
  static normalize(value: number): number {
    return Number.isFinite(value) ? Math.round(Math.max(0, Math.min(100, value))) : 45;
  }
  static async load(context: common.UIAbilityContext): Promise<number> {
    const store = await preferences.getPreferences(context, 'map_overlay_settings');
    const value = await store.get('transparency', 45);
    return typeof value === 'number' ? MapOverlaySettings.normalize(value) : 45;
  }
  static async save(context: common.UIAbilityContext, value: number, previous: number): Promise<void> {
    const store = await preferences.getPreferences(context, 'map_overlay_settings');
    try {
      await store.put('transparency', MapOverlaySettings.normalize(value));
      await store.flush();
    } catch (error) {
      try { await store.put('transparency', previous); await store.flush(); } catch (_) {}
      throw new Error('地图透明度保存失败');
    }
  }
}
