import { preferences } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';

export class MonitorLayoutSettings {
  static async load(context: common.UIAbilityContext): Promise<boolean> {
    const store = await preferences.getPreferences(context, 'monitor_layout_settings');
    return await store.get('compact', false) === true;
  }
  static async save(context: common.UIAbilityContext, compact: boolean, previous: boolean): Promise<void> {
    const store = await preferences.getPreferences(context, 'monitor_layout_settings');
    try {
      await store.put('compact', compact);
      await store.flush();
    } catch (error) {
      try { await store.put('compact', previous); await store.flush(); } catch (_) {}
      throw new Error('监控布局保存失败');
    }
  }
}
