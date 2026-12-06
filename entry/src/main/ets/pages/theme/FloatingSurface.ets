import { ThemeColors } from './ThemeManager';

// Ordinary map content uses a translucent backdrop; native immersive material is
// restricted to supported system surfaces such as navigation and popups.
export class FloatingSurface {
  static color(theme: ThemeColors, immersive: boolean): string {
    const dark = theme.background === '#000000';
    return dark ? (immersive ? '#661C1C1E' : '#B31C1C1E') : (immersive ? '#40FFFFFF' : '#B3FFFFFF');
  }
  static blur(immersive: boolean): BlurStyle {
    return immersive ? BlurStyle.COMPONENT_THIN : BlurStyle.NONE;
  }
  static mode(theme: ThemeColors): ThemeColorMode {
    return theme.background === '#000000' ? ThemeColorMode.DARK : ThemeColorMode.LIGHT;
  }
}
