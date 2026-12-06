import { ShapeTokens } from '../theme/ShapeTokens';
import { FloatingSurface } from '../theme/FloatingSurface';
// MapViewerUI.ets - 地图查看组件
import { CampusMapLocations } from '../utils/CampusMapLocations';
import { MapViewport, MapScreenPoint } from '../utils/MapViewport';
import { CampusMapProjection } from '../utils/CampusMapProjection';
import { MapLocationService, MapLocationState } from '../services/MapLocationService';
import { MapStatusOverlay } from './MapStatusOverlay';
import { common } from '@kit.AbilityKit';
import { ThemeManager, ThemeColors } from '../theme/ThemeManager';

@Component
export struct MapViewerUI {
  @Prop @Watch('onFocusChanged') isActive: boolean = false;
  @Prop @Watch('onLiveLocationChanged') liveLocationEnabled: boolean = false;
  @Prop @Watch('onFocusChanged') campusMode: boolean = false;
  onExitCampusMode: () => void = () => {};
  @Prop @Watch('onFocusChanged') stationIds: number[] = [];
  @Prop targetStationId: number = 0;
  @Prop targetOutletSerial: number = 0;
  @Prop targetLabel: string = '';
  @Prop @Watch('onFocusChanged') targetRevision: number = 0;
  @State locatedStationId: number = 0;
  @State pulseBright: boolean = true;
  private pulseTimer: number = -1;
  private appeared: boolean = false;
  @State liveLocation: MapLocationState = MapLocationService.initialState();
  @State followMyLocation: boolean = false;
  @State requestingMyLocation: boolean = false;
  private focusSignature: string = '';
  private locationRunning: boolean = false;
  private locationRequestVersion: number = 0;
  private locationService: MapLocationService = new MapLocationService((state: MapLocationState) => {
    if (!this.appeared || !this.isActive || !this.liveLocationEnabled) return;
    this.liveLocation = state;
    if (this.followMyLocation && state.status === 'tracking' && this.canShowMyLocation()) this.centerMyLocation();
  });
  @State focusPanelHeight: number = 46;
  @Prop hdsImmersiveEnabled: boolean = true;
  @Prop mapRefreshSeconds: number = 15;
  @Prop mapTransparency: number = 45;
  @Prop theme: ThemeColors = ThemeManager.getDarkColors();

  @State scaleValue: number = 1.0;
  @State pinchValue: number = 1.0;
  @State offsetX: number = 0;
  @State offsetY: number = 0;
  @State lastOffsetX: number = 0;
  @State lastOffsetY: number = 0;

  private schematicFocusActive: boolean = false;
  private schematicPanTop: number = 0;
  private schematicPanRight: number = 0;
  private pinching: boolean = false;
  private panInterrupted: boolean = false;
  private pinchCenterRatioX: number = 0.5;
  private pinchCenterRatioY: number = 0.5;
  private minScale: number = 0.5;
  private maxScale: number = 10.0;
  // 使用资源的实际比例计算可拖动边界，缩放与手指位移保持一比一。
  private imageWidth: number = 5560;
  private imageHeight: number = 6770;
  @State containerWidth: number = 0;
  @State containerHeight: number = 0;
  @State renderPixelRatio: number = 1;

  aboutToAppear(): void {
    this.renderPixelRatio = this.getUIContext().vp2px(1);
    this.appeared = true;
    this.onFocusChanged();
  }

  aboutToDisappear(): void {
    this.appeared = false;
    this.stopPulse();
    this.stopMyLocation();
    this.followMyLocation = false;
    this.focusSignature = '';
  }

  private stopPulse(): void {
    if (this.pulseTimer !== -1) clearInterval(this.pulseTimer);
    this.pulseTimer = -1;
  }

  onFocusChanged(): void {
    if (!this.isActive || !this.appeared) { this.stopPulse(); this.stopMyLocation(); return; }
    this.onLiveLocationChanged();
    const signature = `${this.campusMode}:${this.targetRevision}:${this.targetStationId}:${this.targetOutletSerial}:` +
      this.stationIds.slice().sort((a: number, b: number) => a - b).join(',');
    if (signature !== this.focusSignature) {
      this.focusSignature = signature;
      this.applyFocus();
    } else if (this.locatedStationId > 0 && this.pulseTimer === -1) {
      this.pulseTimer = setInterval(() => { this.pulseBright = !this.pulseBright; }, 650);
    }
  }

  onLiveLocationChanged(): void {
    if (!this.liveLocationEnabled) this.followMyLocation = false;
    if (!this.liveLocationEnabled || !this.isActive || !this.appeared) {
      this.stopMyLocation();
      return;
    }
    if (!this.locationRunning) {
      this.locationRunning = true;
      this.locationService.start(this.getUIContext().getHostContext() as common.UIAbilityContext, false);
    }
  }

  private stopMyLocation(): void {
    this.locationRequestVersion++;
    this.locationRunning = false;
    this.requestingMyLocation = false;
    this.locationService.stop();
    this.liveLocation = MapLocationService.initialState();
  }

  private async requestMyLocation(): Promise<void> {
    if (!this.liveLocationEnabled || !this.appeared || !this.isActive || this.requestingMyLocation) return;
    if (this.liveLocation.status === 'disabled') {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      context.startAbility({ bundleName: 'com.huawei.hmos.settings',
        abilityName: 'com.huawei.hmos.settings.MainAbility', uri: 'location_manager_settings' })
        .catch(() => {
          if (this.appeared && this.isActive && this.liveLocationEnabled) {
            this.liveLocation.message = '请在系统设置中开启位置服务后重试';
          }
        });
      return;
    }
    this.followMyLocation = true;
    if (this.liveLocation.status === 'tracking' && this.canShowMyLocation()) {
      this.centerMyLocation();
      return;
    }
    this.locationRunning = true;
    this.requestingMyLocation = true;
    const version = ++this.locationRequestVersion;
    try {
      await this.locationService.start(this.getUIContext().getHostContext() as common.UIAbilityContext, true);
    } finally {
      if (version === this.locationRequestVersion) this.requestingMyLocation = false;
    }
  }

  private canShowMyLocation(): boolean {
    return this.liveLocationEnabled && this.liveLocation.hasFix &&
      CampusMapProjection.project(this.liveLocation.latitude, this.liveLocation.longitude)?.inside === true;
  }

  private myLocationPosition(): MapScreenPoint {
    const point = CampusMapProjection.project(this.liveLocation.latitude, this.liveLocation.longitude);
    return MapViewport.point(this.containerWidth, this.containerHeight, this.imageWidth, this.imageHeight,
      point?.x || 0, point?.y || 0, this.scaleValue, this.offsetX, this.offsetY, this.renderPixelRatio);
  }

  private myLocationRotation(): number {
    return CampusMapProjection.headingRotation(this.liveLocation.latitude, this.liveLocation.longitude, this.liveLocation.heading) ?? 0;
  }

  private myAccuracyRadius(): number {
    return Math.min(3000, CampusMapProjection.accuracyRadius(this.liveLocation.accuracy, this.liveLocation.latitude) *
      Math.max(this.getFittedWidth() / this.imageWidth, this.getFittedHeight() / this.imageHeight) * this.scaleValue);
  }

  private centerMyLocation(): void {
    const point = CampusMapProjection.project(this.liveLocation.latitude, this.liveLocation.longitude);
    if (!point?.inside || this.containerWidth <= 0 || this.containerHeight <= 0) return;
    this.clearSchematicFocus();
    const view = MapViewport.focus(this.containerWidth, this.containerHeight, this.imageWidth, this.imageHeight,
      point.x, point.y, 5, this.renderPixelRatio);
    this.scaleValue = view.scale;
    this.pinchValue = view.scale;
    this.offsetX = view.offsetX;
    this.offsetY = view.offsetY;
    this.lastOffsetX = view.offsetX;
    this.lastOffsetY = view.offsetY;
  }

  private myLocationTitle(): string {
    if (this.liveLocation.hasFix && !this.canShowMyLocation()) return '当前位置在校园图范围外';
    if (this.liveLocation.status === 'stale') return '位置已过期';
    if (this.liveLocation.status === 'tracking') return this.followMyLocation ? '我的位置 · 跟随中' : '我的位置';
    if (this.liveLocation.status === 'locating') return '正在获取我的位置';
    return '我的位置';
  }

  private myLocationHint(): string {
    if (this.liveLocation.status === 'disabled') return '点击开启系统位置服务';
    if (this.liveLocation.status === 'tracking') {
      if (!this.canShowMyLocation()) return '校园图仅显示校区及周边范围';
      const direction = this.liveLocation.headingSource === 'compass' ? '设备朝向' :
        this.liveLocation.headingSource === 'movement' ? '移动方向' : '方向暂不可用';
      const accuracy = this.liveLocation.accuracy > 0 ? `约${Math.ceil(this.liveLocation.accuracy)}米` : '精度暂未知';
      return `${this.liveLocation.precise ? '定位' : '大致位置'}${accuracy} · ${direction}`;
    }
    return this.liveLocation.message;
  }

  private myLocationAccessibility(): string {
    const heading = this.liveLocation.headingSource === 'unknown' ? '' : `，北向顺时针${Math.round(this.liveLocation.heading)}度`;
    return `${this.myLocationTitle()}，${this.myLocationHint()}${heading}`;
  }

  private applyFocus(): void {
    if (!this.isActive || this.containerWidth <= 0 || this.containerHeight <= 0) return;
    this.followMyLocation = false;
    this.clearSchematicFocus();
    if (this.campusMode) { this.locatedStationId = 0; this.stopPulse(); this.resetView(); return; }
    const point = CampusMapLocations.findOutlet(this.targetStationId, this.targetOutletSerial) || CampusMapLocations.find(this.targetStationId);
    this.locatedStationId = point ? point.stationId : 0;
    const street = CampusMapLocations.isStreetConfig(this.stationIds);
    const center = point || CampusMapLocations.streetCenter();
    const scale = point ? 5 : street ? 3.2 : 1;
    const view = MapViewport.focus(this.containerWidth, this.containerHeight, this.imageWidth, this.imageHeight,
      point || street ? center.x : 0.5, point || street ? center.y : 0.5, scale, this.renderPixelRatio);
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

  private clearSchematicFocus(): void {
    this.schematicFocusActive = false;
    this.schematicPanTop = 0;
    this.schematicPanRight = 0;
  }
  private focusSchematic(): void {
    if (!this.isActive || this.containerWidth <= 0 || this.containerHeight <= 0) return;
    this.followMyLocation = false;
    this.schematicFocusActive = true;
    // Fit the entire source-image board into the space below both top panels,
    // above the floating navigation, and to the left of the zoom toolbar.
    const left = 16;
    const right = 80;
    const top = this.focusPanelHeight + 132;
    const bottom = 100;
    const availableWidth = Math.max(1, this.containerWidth - left - right);
    const availableHeight = Math.max(1, this.containerHeight - top - bottom);
    const fittedWidth = this.getFittedWidth();
    const fittedHeight = this.getFittedHeight();
    if (fittedWidth <= 0 || fittedHeight <= 0) return;
    const scale = Math.max(this.minScale, Math.min(5,
      availableWidth / (1070 / 5560 * fittedWidth), availableHeight / (705 / 6770 * fittedHeight)));
    this.scaleValue = scale; this.pinchValue = scale;
    this.offsetX = left + availableWidth / 2 - this.containerWidth / 2 + (0.5 - 4935 / 5560) * fittedWidth * scale;
    this.offsetY = top + availableHeight / 2 - this.containerHeight / 2 + (0.5 - 432.5 / 6770) * fittedHeight * scale;
    const maxX = Math.max(0, (fittedWidth * scale - this.containerWidth) / 2);
    const maxY = Math.max(0, (fittedHeight * scale - this.containerHeight) / 2);
    // The image's top/right edges may move under the overlay reserve. Both
    // image and annotations still consume exactly the same offset and scale.
    this.schematicPanTop = Math.max(0, this.offsetY - maxY) + 16;
    this.schematicPanRight = Math.max(0, -this.offsetX - maxX) + 16;
    this.clampOffset();
    this.lastOffsetX = this.offsetX; this.lastOffsetY = this.offsetY;
  }
  private markerPosition(): MapScreenPoint {
    const point = CampusMapLocations.findOutlet(this.locatedStationId, this.targetOutletSerial) || CampusMapLocations.find(this.locatedStationId);
    return MapViewport.point(this.containerWidth, this.containerHeight, this.imageWidth, this.imageHeight,
      point?.x || 0, point?.y || 0, this.scaleValue, this.offsetX, this.offsetY, this.renderPixelRatio);
  }

  build() {
    Stack({ alignContent: Alignment.BottomEnd }) {
      // Map image with gestures
      Stack() {
        Image($r('app.media.map'))
          // 图片与覆盖物共用物理像素对齐后的画布，避免 Contain 内部取整在放大后形成偏移。
          .width(this.getFittedWidth())
          .height(this.getFittedHeight())
          .objectFit(ImageFit.Fill)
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
        MapStatusOverlay({ onSchematicFocus: () => { this.focusSchematic(); }, refreshSeconds: this.mapRefreshSeconds, campusMode: this.campusMode, topOffset: this.campusMode || this.locatedStationId > 0 || CampusMapLocations.isStreetConfig(this.stationIds) ? this.focusPanelHeight + 20 : 12, hdsImmersiveEnabled: this.hdsImmersiveEnabled, isActive: this.isActive, stationIds: this.stationIds, transparency: this.mapTransparency,
          viewWidth: this.containerWidth, viewHeight: this.containerHeight, imageWidth: this.imageWidth,
          imageHeight: this.imageHeight, pixelRatio: this.renderPixelRatio, zoom: this.scaleValue,
          offsetX: this.offsetX, offsetY: this.offsetY, theme: this.theme })
        if (this.canShowMyLocation() && this.isActive) {
          Circle().width(this.myAccuracyRadius() * 2).height(this.myAccuracyRadius() * 2)
            .fill(this.liveLocation.status === 'stale' ? '#16808080' : '#180A84FF')
            .stroke(this.liveLocation.status === 'stale' ? '#40808080' : '#500A84FF').strokeWidth(1)
            .position({ x: this.myLocationPosition().x - this.myAccuracyRadius(),
              y: this.myLocationPosition().y - this.myAccuracyRadius() }).hitTestBehavior(HitTestMode.None)
          Stack() {
            Circle().width(36).height(36).fill('#DFFFFFFF')
            if (this.liveLocation.headingSource !== 'unknown' && this.liveLocation.status === 'tracking') {
              Polygon().width(32).height(32).points([[16, 1], [29, 29], [16, 23], [3, 29]])
                .fill('#007DFF').stroke(Color.White).strokeWidth(1.5).rotate({ angle: this.myLocationRotation() })
            } else {
              Circle().width(18).height(18).fill(this.liveLocation.status === 'stale' ? '#8E939A' : '#007DFF')
                .stroke(Color.White).strokeWidth(2)
            }
          }.id('mapMyPositionMarker').width(40).height(40)
            .position({ x: this.myLocationPosition().x - 20, y: this.myLocationPosition().y - 20 })
            .accessibilityText(this.myLocationAccessibility())
            .hitTestBehavior(HitTestMode.None)
        }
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
              this.followMyLocation = false;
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
              this.followMyLocation = false;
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
        if (resized) {
          if (this.followMyLocation && this.canShowMyLocation()) this.centerMyLocation();
          else if (this.schematicFocusActive) this.focusSchematic();
          else this.applyFocus();
        }
      })

      if (this.campusMode || this.locatedStationId > 0 || CampusMapLocations.isStreetConfig(this.stationIds)) {
        Row({ space: 8 }) {
          Text(this.campusMode ? '发疯模式 · 清水河全校' : this.locatedStationId > 0 ? this.targetLabel : '商业街充电区')
            .id('mapFocusLabel').fontSize(13).fontWeight(FontWeight.Medium).fontColor(this.theme.textPrimary)
            .maxLines(2).layoutWeight(1)
          Button(this.campusMode ? '退出' : this.locatedStationId > 0 ? '找桩' : '查看').id('mapRefocusButton')
            .type(ButtonType.Normal).width(56).height(30).fontSize(11).padding({ left: 4, right: 4 })
            .borderRadius(ShapeTokens.CONTROL).backgroundColor(this.theme.accent).fontColor(this.theme.onAccent)
            .onClick(() => { if (this.campusMode) this.onExitCampusMode(); else this.applyFocus(); })
        }.id('mapFocusPanel').padding({ left: 12, right: 12, top: 8, bottom: 8 })
          .width(Math.max(240, this.containerWidth - 32)).position({ x: 16, y: 12 }).borderRadius(ShapeTokens.CARD)
          .backgroundColor(FloatingSurface.color(this.theme, this.hdsImmersiveEnabled))
          .backgroundBlurStyle(FloatingSurface.blur(this.hdsImmersiveEnabled), { colorMode: FloatingSurface.mode(this.theme) })
          .onAreaChange((_old: Area, value: Area) => { this.focusPanelHeight = Number(value.height); })
      }
      if (this.liveLocationEnabled) {
        Button() {
          Row({ space: 8 }) {
            Stack() {
              Circle().width(18).height(18).fill(Color.Transparent).stroke(this.theme.accent).strokeWidth(1.5)
              Circle().width(6).height(6).fill(this.followMyLocation ? this.theme.accent : Color.Transparent)
                .stroke(this.theme.accent).strokeWidth(1.5)
              Rect().width(2).height(5).fill(this.theme.accent).position({ x: 11, y: 0 })
              Rect().width(2).height(5).fill(this.theme.accent).position({ x: 11, y: 19 })
              Rect().width(5).height(2).fill(this.theme.accent).position({ x: 0, y: 11 })
              Rect().width(5).height(2).fill(this.theme.accent).position({ x: 19, y: 11 })
            }.width(24).height(24)
            Column({ space: 3 }) {
              Text(this.myLocationTitle()).fontSize(12).fontWeight(FontWeight.Medium).fontColor(this.theme.textPrimary).maxLines(2)
              Text(this.myLocationHint()).id('mapMyLocationStatus').fontSize(10).fontColor(this.theme.textSecondary).maxLines(2)
            }.layoutWeight(1).alignItems(HorizontalAlign.Start)
          }.padding(10)
        }.id('mapMyLocation').type(ButtonType.Normal).width(Math.max(180, this.containerWidth - 104))
          .enabled(!this.requestingMyLocation)
          .borderRadius(ShapeTokens.CARD).backgroundColor(FloatingSurface.color(this.theme, this.hdsImmersiveEnabled))
          .backgroundBlurStyle(FloatingSurface.blur(this.hdsImmersiveEnabled), { colorMode: FloatingSurface.mode(this.theme) })
          .position({ x: 16, y: Math.max(100, this.containerHeight - 166) })
          .accessibilityText('定位到我的位置，点击开始或重新定位').onClick(() => this.requestMyLocation())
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
        .borderRadius(ShapeTokens.CONTROL)
        .enabled(this.scaleValue < this.maxScale)
        .id('mapZoomIn').accessibilityText('放大地图')
        .onClick(() => this.setScale(this.scaleValue + 0.25))

        // Current zoom percentage text
        Text(`${(this.scaleValue * 100).toFixed(0)}%`).id('mapZoomValue')
          .fontSize(12)
          .fontColor(this.theme.infoText)
          .fontWeight(FontWeight.Medium)
          .padding({ top: 2, bottom: 2 }).backgroundColor(this.theme.infoSurface).borderRadius(ShapeTokens.BADGE)
          .textAlign(TextAlign.Center)
          .width(48)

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
        .borderRadius(ShapeTokens.CONTROL)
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
        .borderRadius(ShapeTokens.CONTROL)
        .id('mapReset').accessibilityText('复位地图')
        .onClick(() => {
          this.resetView();
        })
      }
      .id('mapZoomToolbar').padding(4)
      .backgroundColor(FloatingSurface.color(this.theme, this.hdsImmersiveEnabled))
          .backgroundBlurStyle(FloatingSurface.blur(this.hdsImmersiveEnabled), { colorMode: FloatingSurface.mode(this.theme) })
      .borderRadius(ShapeTokens.CARD)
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
    this.clearSchematicFocus();
    this.followMyLocation = false;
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
    this.followMyLocation = false;
    const previousScale = this.scaleValue;
    this.scaleValue = Math.max(this.minScale, Math.min(this.maxScale, scale));
    // 工具栏缩放保持当前视口中心，避免放大后目标区域移出屏幕。
    this.offsetX *= this.scaleValue / previousScale;
    this.offsetY *= this.scaleValue / previousScale;
    this.pinchValue = this.scaleValue;
    this.clampOffset();
    this.lastOffsetX = this.offsetX;
    this.lastOffsetY = this.offsetY;
  }

  private getFittedWidth(): number {
    return MapViewport.fitted(this.containerWidth, this.containerHeight, this.imageWidth, this.imageHeight, this.renderPixelRatio).width;
  }

  private getFittedHeight(): number {
    return MapViewport.fitted(this.containerWidth, this.containerHeight, this.imageWidth, this.imageHeight, this.renderPixelRatio).height;
  }

  private clampOffset(): void {
    const maxOffsetX = Math.max(0, (this.getFittedWidth() * this.scaleValue - this.containerWidth) / 2);
    const maxOffsetY = Math.max(0, (this.getFittedHeight() * this.scaleValue - this.containerHeight) / 2);
    this.offsetX = Math.max(-maxOffsetX - this.schematicPanRight, Math.min(maxOffsetX, this.offsetX));
    this.offsetY = Math.max(-maxOffsetY, Math.min(maxOffsetY + this.schematicPanTop, this.offsetY));
  }
}
