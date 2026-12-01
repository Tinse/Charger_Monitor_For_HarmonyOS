// MapViewerUI.ets - 地图查看组件
import { CampusMapLocations } from '../utils/CampusMapLocations';
import { MapViewport, MapScreenPoint } from '../utils/MapViewport';
import { ThemeManager, ThemeColors } from '../theme/ThemeManager';

@Component
export struct MapViewerUI {
  @Prop @Watch('onFocusChanged') isActive: boolean = false;
  @Prop @Watch('onFocusChanged') stationIds: number[] = [];
  @Prop targetStationId: number = 0;
  @Prop targetOutletSerial: number = 0;
  @Prop targetLabel: string = '';
  @Prop @Watch('onFocusChanged') targetRevision: number = 0;
  @State locatedStationId: number = 0;
  @State pulseBright: boolean = true;
  private pulseTimer: number = -1;
  private appeared: boolean = false;
  @Prop theme: ThemeColors = ThemeManager.getDarkColors();

  @State scaleValue: number = 1.0;
  @State pinchValue: number = 1.0;
  @State offsetX: number = 0;
  @State offsetY: number = 0;
  @State lastOffsetX: number = 0;
  @State lastOffsetY: number = 0;

  private pinching: boolean = false;
  private panInterrupted: boolean = false;
  private pinchCenterRatioX: number = 0.5;
  private pinchCenterRatioY: number = 0.5;
  private minScale: number = 0.5;
  private maxScale: number = 5.0;
  // 使用资源的实际比例计算可拖动边界，缩放与手指位移保持一比一。
  private imageWidth: number = 5560;
  private imageHeight: number = 6770;
  @State containerWidth: number = 0;
  @State containerHeight: number = 0;

  aboutToAppear(): void { this.appeared = true; this.onFocusChanged(); }

  aboutToDisappear(): void { this.appeared = false; this.stopPulse(); }

  private stopPulse(): void {
    if (this.pulseTimer !== -1) clearInterval(this.pulseTimer);
    this.pulseTimer = -1;
  }

  onFocusChanged(): void {
    this.stopPulse();
    if (!this.isActive || !this.appeared) return;
    this.applyFocus();
  }

  private applyFocus(): void {
    if (!this.isActive || this.containerWidth <= 0 || this.containerHeight <= 0) return;
    const point = CampusMapLocations.findOutlet(this.targetStationId, this.targetOutletSerial) || CampusMapLocations.find(this.targetStationId);
    this.locatedStationId = point ? point.stationId : 0;
    const street = CampusMapLocations.isStreetConfig(this.stationIds);
    const center = point || CampusMapLocations.streetCenter();
    const scale = point ? 5 : street ? 3.2 : 1;
    const view = MapViewport.focus(this.containerWidth, this.containerHeight, this.imageWidth, this.imageHeight,
      point || street ? center.x : 0.5, point || street ? center.y : 0.5, scale);
    this.scaleValue = view.scale;
    this.pinchValue = view.scale;
    this.offsetX = view.offsetX;
    this.offsetY = view.offsetY;
    this.lastOffsetX = view.offsetX;
    this.lastOffsetY = view.offsetY;
    this.stopPulse();
    this.pulseBright = true;
    if (point) this.pulseTimer = setInterval(() => { this.pulseBright = !this.pulseBright; }, 650);
  }

  private markerPosition(): MapScreenPoint {
    const point = CampusMapLocations.findOutlet(this.locatedStationId, this.targetOutletSerial) || CampusMapLocations.find(this.locatedStationId);
    return MapViewport.point(this.containerWidth, this.containerHeight, this.imageWidth, this.imageHeight,
      point?.x || 0, point?.y || 0, this.scaleValue, this.offsetX, this.offsetY);
  }

  build() {
    Stack({ alignContent: Alignment.BottomEnd }) {
      // Map image with gestures
      Stack() {
        Image($r('app.media.map'))
          .width('100%')
          .height('100%')
          .objectFit(ImageFit.Contain)
          .accessibilityText('清水河校区充电站分布图，可双指缩放、单指拖动')
          .onComplete(event => {
            if (event && event.width > 0 && event.height > 0) {
              this.imageWidth = event.width;
              this.imageHeight = event.height;
              this.clampOffset();
            }
          })
          .scale({ x: this.scaleValue, y: this.scaleValue })
          .translate({ x: this.offsetX, y: this.offsetY })
        if (this.locatedStationId > 0 && this.isActive) {
          Stack() {
            Circle().width(this.pulseBright ? 48 : 30).height(this.pulseBright ? 48 : 30)
              .fill('#33FF4D00').stroke('#FF5A1F').strokeWidth(2).opacity(this.pulseBright ? 1 : 0.35)
            Circle().width(16).height(16).fill('#FF4D00').stroke(Color.White).strokeWidth(3)
          }.id('mapLocationMarker').width(52).height(52)
            .position({ x: this.markerPosition().x - 26, y: this.markerPosition().y - 26 })
            .accessibilityText(`${this.targetLabel}的位置，${this.pulseBright ? '高亮' : '闪烁'}`)
            .hitTestBehavior(HitTestMode.None)
        }
      }
      .width('100%')
      .height('100%')
      .clip(true)
      .gesture(
        GestureGroup(GestureMode.Parallel,
          PinchGesture({ fingers: 2 })
            .onActionStart((event: GestureEvent) => {
              this.pinchValue = this.scaleValue;
              this.pinching = true;
              this.panInterrupted = true;
              this.calculatePinchCenterRatio(event.pinchCenterX, event.pinchCenterY);
            })
            .onActionUpdate((event: GestureEvent) => {
              let newScale = this.pinchValue * event.scale;
              newScale = Math.max(this.minScale, Math.min(this.maxScale, newScale));
              this.scaleValue = newScale;
              this.adjustOffsetOnPinchScale(event.pinchCenterX, event.pinchCenterY);
            })
            .onActionEnd(() => { this.pinching = false; })
            .onActionCancel(() => { this.pinching = false; }),
          PanGesture({ fingers: 1, direction: PanDirection.All })
            .onActionStart(() => {
              this.panInterrupted = this.pinching;
              this.lastOffsetX = this.offsetX;
              this.lastOffsetY = this.offsetY;
            })
            .onActionUpdate((event: GestureEvent) => {
              if (!this.panInterrupted && this.scaleValue > 1.0) {
                this.offsetX = this.lastOffsetX + event.offsetX;
                this.offsetY = this.lastOffsetY + event.offsetY;
                this.clampOffset();
              }
            })
            .onActionEnd(() => {
              this.lastOffsetX = this.offsetX;
              this.lastOffsetY = this.offsetY;
            })
        )
      )
      .onAreaChange((oldValue: Area, newValue: Area) => {
        const resized = this.containerWidth !== Number(newValue.width) || this.containerHeight !== Number(newValue.height);
        this.containerWidth = Number(newValue.width);
        this.containerHeight = Number(newValue.height);
        this.clampOffset();
        this.lastOffsetX = this.offsetX;
        this.lastOffsetY = this.offsetY;
        if (resized) this.applyFocus();
      })

      if (this.locatedStationId > 0 || CampusMapLocations.isStreetConfig(this.stationIds)) {
        Row({ space: 8 }) {
          Column({ space: 4 }) {
            Text(this.locatedStationId > 0 ? this.targetLabel : '商业街充电区')
              .id('mapFocusLabel').fontSize(14).fontWeight(FontWeight.Medium).fontColor(this.theme.textPrimary).maxLines(2)
            Text(this.locatedStationId > 0 ? '闪烁圆点标示充电桩位置' : '已放大至商业街，可继续缩放查看')
              .fontSize(11).fontColor(this.theme.textSecondary)
          }.layoutWeight(1).alignItems(HorizontalAlign.Start)
          Button('定位').id('mapRefocusButton').height(40).fontSize(12)
            .backgroundColor(this.theme.accent).fontColor(this.theme.onAccent).onClick(() => this.applyFocus())
        }.padding(12).width('90%').position({ x: '5%', y: 12 }).borderRadius(16)
          .backgroundColor(this.theme.cardBackground)
      }
      // Floating toolbar card in bottom-right corner
      Column({ space: 4 }) {
        // Zoom in button
        Button() {
          Text('+')
            .fontSize(20)
            .fontWeight(FontWeight.Bold)
            .fontColor(this.theme.textPrimary)
        }
        .width(44)
        .height(44)
        .backgroundColor(Color.Transparent)
        .borderRadius(10)
        .enabled(this.scaleValue < this.maxScale)
        .id('mapZoomIn').accessibilityText('放大地图')
        .onClick(() => this.setScale(this.scaleValue + 0.25))

        // Current zoom percentage text
        Text(`${(this.scaleValue * 100).toFixed(0)}%`).id('mapZoomValue')
          .fontSize(12)
          .fontColor(this.theme.infoText)
          .fontWeight(FontWeight.Medium)
          .padding({ top: 2, bottom: 2 }).backgroundColor(this.theme.infoSurface).borderRadius(8)
          .textAlign(TextAlign.Center)
          .width(44)

        // Zoom out button
        Button() {
          Text('-')
            .fontSize(20)
            .fontWeight(FontWeight.Bold)
            .fontColor(this.theme.textPrimary)
        }
        .width(44)
        .height(44)
        .backgroundColor(Color.Transparent)
        .borderRadius(10)
        .enabled(this.scaleValue > this.minScale)
        .id('mapZoomOut').accessibilityText('缩小地图')
        .onClick(() => this.setScale(this.scaleValue - 0.25))

        // Divider line
        Row()
          .width(24)
          .height(1)
          .backgroundColor(this.theme.border)
          .margin({ top: 2, bottom: 2 })

        // Reset button
        Button() {
          SymbolGlyph($r('sys.symbol.arrow_counterclockwise'))
            .fontSize(20)
            .fontColor([this.theme.textPrimary])
        }
        .width(44)
        .height(44)
        .backgroundColor(Color.Transparent)
        .borderRadius(10)
        .id('mapReset').accessibilityText('复位地图')
        .onClick(() => {
          this.resetView();
        })
      }
      .padding(4)
      .backgroundColor(this.theme.cardBackground)
      .borderRadius(16)
      .shadow({
        radius: 12,
        color: '#1A000000',
        offsetX: 0,
        offsetY: 2
      })
      .border({ width: 0.5, color: this.theme.border })
      .margin({ right: 16, bottom: 104 })
    }
    .width('100%')
    .height('100%')
    .backgroundColor(this.theme.background)
  }

  private calculatePinchCenterRatio(centerX: number, centerY: number) {
    const displayWidth = this.getFittedWidth() * this.scaleValue;
    const displayHeight = this.getFittedHeight() * this.scaleValue;
    if (displayWidth <= 0 || displayHeight <= 0) return;
    const imgLeft = (this.containerWidth - displayWidth) / 2 + this.offsetX;
    const imgTop = (this.containerHeight - displayHeight) / 2 + this.offsetY;
    this.pinchCenterRatioX = (centerX - imgLeft) / displayWidth;
    this.pinchCenterRatioY = (centerY - imgTop) / displayHeight;
    this.pinchCenterRatioX = Math.max(0, Math.min(1, this.pinchCenterRatioX));
    this.pinchCenterRatioY = Math.max(0, Math.min(1, this.pinchCenterRatioY));
  }

  private adjustOffsetOnPinchScale(centerX: number, centerY: number) {
    const scaledWidth = this.getFittedWidth() * this.scaleValue;
    const scaledHeight = this.getFittedHeight() * this.scaleValue;
    this.offsetX = centerX - this.containerWidth / 2 + (0.5 - this.pinchCenterRatioX) * scaledWidth;
    this.offsetY = centerY - this.containerHeight / 2 + (0.5 - this.pinchCenterRatioY) * scaledHeight;
    this.clampOffset();
  }

  private resetView() {
    this.getUIContext().animateTo({ duration: 300, curve: Curve.EaseOut }, () => {
      this.scaleValue = 1.0;
      this.pinchValue = 1.0;
      this.offsetX = 0;
      this.offsetY = 0;
      this.lastOffsetX = 0;
      this.lastOffsetY = 0;
    });
  }

  private setScale(scale: number): void {
    this.scaleValue = Math.max(this.minScale, Math.min(this.maxScale, scale));
    this.pinchValue = this.scaleValue;
    this.clampOffset();
    this.lastOffsetX = this.offsetX;
    this.lastOffsetY = this.offsetY;
  }

  private getFittedWidth(): number {
    if (this.containerWidth <= 0 || this.containerHeight <= 0) return 0;
    return Math.min(this.containerWidth, this.containerHeight * this.imageWidth / this.imageHeight);
  }

  private getFittedHeight(): number {
    if (this.containerWidth <= 0 || this.containerHeight <= 0) return 0;
    return Math.min(this.containerHeight, this.containerWidth * this.imageHeight / this.imageWidth);
  }

  private clampOffset(): void {
    const maxOffsetX = Math.max(0, (this.getFittedWidth() * this.scaleValue - this.containerWidth) / 2);
    const maxOffsetY = Math.max(0, (this.getFittedHeight() * this.scaleValue - this.containerHeight) / 2);
    this.offsetX = Math.max(-maxOffsetX, Math.min(maxOffsetX, this.offsetX));
    this.offsetY = Math.max(-maxOffsetY, Math.min(maxOffsetY, this.offsetY));
  }
}
