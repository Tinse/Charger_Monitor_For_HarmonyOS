export interface MapViewTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface MapScreenPoint {
  x: number;
  y: number;
}

export interface MapDimensions {
  width: number;
  height: number;
}

// 图片与标记共用适合视口的居中尺寸；可按设备像素对齐后显式绘制。
export class MapViewport {
  private static finite(value: number, fallback: number = 0): number {
    return Number.isFinite(value) ? value : fallback;
  }

  private static ratio(value: number): number {
    return Math.max(0, Math.min(1, MapViewport.finite(value, 0.5)));
  }

  private static scale(value: number): number {
    return Math.max(0.5, Math.min(10, MapViewport.finite(value, 1)));
  }

  static fitted(width: number, height: number, imageWidth: number, imageHeight: number,
    pixelRatio: number = 0): MapDimensions {
    if (!Number.isFinite(width) || !Number.isFinite(height) || !Number.isFinite(imageWidth) ||
      !Number.isFinite(imageHeight) || width <= 0 || height <= 0 || imageWidth <= 0 || imageHeight <= 0) {
      return { width: 0, height: 0 };
    }
    const fit = Math.min(width / imageWidth, height / imageHeight);
    if (Number.isFinite(pixelRatio) && pixelRatio > 0) {
      return {
        width: Math.round(imageWidth * fit * pixelRatio) / pixelRatio,
        height: Math.round(imageHeight * fit * pixelRatio) / pixelRatio
      };
    }
    return { width: imageWidth * fit, height: imageHeight * fit };
  }

  static focus(width: number, height: number, imageWidth: number, imageHeight: number,
    x: number, y: number, scale: number, pixelRatio: number = 0): MapViewTransform {
    const zoom = MapViewport.scale(scale);
    const fitted = MapViewport.fitted(width, height, imageWidth, imageHeight, pixelRatio);
    const scaledWidth = fitted.width * zoom;
    const scaledHeight = fitted.height * zoom;
    const maxX = Math.max(0, (scaledWidth - MapViewport.finite(width)) / 2);
    const maxY = Math.max(0, (scaledHeight - MapViewport.finite(height)) / 2);
    return {
      scale: zoom,
      offsetX: Math.max(-maxX, Math.min(maxX, (0.5 - MapViewport.ratio(x)) * scaledWidth)),
      offsetY: Math.max(-maxY, Math.min(maxY, (0.5 - MapViewport.ratio(y)) * scaledHeight))
    };
  }

  static point(width: number, height: number, imageWidth: number, imageHeight: number,
    x: number, y: number, scale: number, offsetX: number, offsetY: number, pixelRatio: number = 0): MapScreenPoint {
    const fitted = MapViewport.fitted(width, height, imageWidth, imageHeight, pixelRatio);
    const zoom = MapViewport.scale(scale);
    return {
      x: MapViewport.finite(width) / 2 + (MapViewport.ratio(x) - 0.5) * fitted.width * zoom + MapViewport.finite(offsetX),
      y: MapViewport.finite(height) / 2 + (MapViewport.ratio(y) - 0.5) * fitted.height * zoom + MapViewport.finite(offsetY)
    };
  }
}
