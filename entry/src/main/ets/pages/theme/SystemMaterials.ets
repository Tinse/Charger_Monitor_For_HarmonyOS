import { uiMaterial } from '@kit.ArkUI';

// Explicit opt-in only on system-supported controls and menu/sheet surfaces.
export class SystemMaterials {
  private static available: boolean | undefined;
  private static controlValue: uiMaterial.Material | undefined;
  private static overlayValue: uiMaterial.Material | undefined;
  static enabled(requested: boolean): boolean {
    if (!requested) return false;
    if (SystemMaterials.available === undefined) {
      try { SystemMaterials.available = uiMaterial.isImmersiveMaterialSupported(); }
      catch (_) { SystemMaterials.available = false; }
    }
    return SystemMaterials.available === true;
  }
  static control(requested: boolean): uiMaterial.Material {
    if (!SystemMaterials.enabled(requested)) return uiMaterial.Material.empty;
    if (!SystemMaterials.controlValue) SystemMaterials.controlValue = new uiMaterial.ImmersiveMaterial();
    return SystemMaterials.controlValue;
  }
  static overlay(requested: boolean): uiMaterial.Material {
    if (!SystemMaterials.enabled(requested)) return uiMaterial.Material.empty;
    if (!SystemMaterials.overlayValue) SystemMaterials.overlayValue = new uiMaterial.ImmersiveMaterial({ style: uiMaterial.ImmersiveStyle.ULTRA_THICK });
    return SystemMaterials.overlayValue;
  }
}
