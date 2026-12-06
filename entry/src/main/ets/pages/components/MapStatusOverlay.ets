import { ShapeTokens } from '../theme/ShapeTokens';
import { FloatingSurface } from '../theme/FloatingSurface';
import { StationService, StationLoadProgress, StationSnapshot } from '../services/StationService';
import { CampusMapLocations } from '../utils/CampusMapLocations';
import { MapPoleStatus, MapPoleState } from '../utils/MapPoleStatus';
import { MapViewport, MapScreenPoint } from '../utils/MapViewport';
import { ThemeManager, ThemeColors } from '../theme/ThemeManager';

@Component
export struct MapStatusOverlay {
  @Prop @Watch('sync') isActive: boolean = false;
  @Prop @Watch('sync') stationIds: number[] = [];
  @Prop hdsImmersiveEnabled: boolean = true;
  @Prop topOffset: number = 12;
  @Prop transparency: number = 45;
  @Prop viewWidth: number = 0;
  @Prop viewHeight: number = 0;
  @Prop imageWidth: number = 5560;
  @Prop imageHeight: number = 6770;
  @Prop pixelRatio: number = 1;
  @Prop zoom: number = 1;
  @Prop offsetX: number = 0;
  @Prop offsetY: number = 0;
  @Prop theme: ThemeColors = ThemeManager.getDarkColors();
  @State poles: MapPoleState[] = [];
  @State loading: boolean = false;
  @State completed: number = 0;
  @State total: number = 0;
  @State failed: number = 0;
  @State elapsed: number = 0;
  private appeared: boolean = false;
  private timer: number = -1;
  private version: number = 0;
  private signature: string = '';
  private lastStarted: number = 0;

  aboutToAppear(): void { this.appeared = true; this.sync(); }
  aboutToDisappear(): void { this.appeared = false; this.sync(); }
  sync(): void {
    const signature = Array.from(new Set(this.stationIds)).sort((a: number, b: number) => a - b).join(',');
    if (!this.appeared || !this.isActive || signature !== this.signature) {
      this.version++;
      if (this.timer !== -1) clearInterval(this.timer);
      this.timer = -1;
      this.loading = false;
      this.signature = signature;
    }
    if (!this.appeared || !this.isActive || this.timer !== -1) return;
    this.updatePoles();
    this.refresh(false);
    this.timer = setInterval(() => {
      this.updatePoles();
      this.elapsed = Math.floor((Date.now() - this.lastStarted) / 1000);
      if (!this.loading && Date.now() - this.lastStarted >= 15000) this.refresh(false);
    }, 1000);
  }
  private updatePoles(): void {
    const snapshots: StationSnapshot[] = [];
    this.stationIds.forEach(id => {
      const snapshot = StationService.getSnapshot(id, '');
      if (snapshot) snapshots.push(snapshot);
    });
    this.poles = MapPoleStatus.build(this.stationIds, snapshots, Date.now());
  }
  private async refresh(manual: boolean): Promise<void> {
    if (this.loading || !this.appeared || !this.isActive) return;
    const config: Record<string, number> = {};
    this.stationIds.forEach(id => { if (CampusMapLocations.find(id)) config[String(id)] = id; });
    this.total = Object.keys(config).length;
    if (!this.total) return;
    const version = this.version;
    this.loading = true; this.completed = 0; this.failed = 0; this.elapsed = 0;
    this.lastStarted = Date.now();
    try {
      await StationService.fetchStationsForConfig(config, (step: StationLoadProgress) => {
        if (version !== this.version) return;
        this.completed = step.completed; this.failed = step.failed;
        this.updatePoles();
      }, true, () => this.appeared && this.isActive && version === this.version, manual);
    } catch (_) {
      if (version === this.version) this.failed = this.total;
    } finally {
      if (version === this.version) { this.loading = false; this.updatePoles(); }
    }
  }
  private point(pole: MapPoleState): MapScreenPoint {
    return MapViewport.point(this.viewWidth, this.viewHeight, this.imageWidth, this.imageHeight,
      pole.x, pole.y, this.zoom, this.offsetX, this.offsetY, this.pixelRatio);
  }
  private unit(): number {
    return MapViewport.fitted(this.viewWidth, this.viewHeight, this.imageWidth, this.imageHeight, this.pixelRatio).width / this.imageWidth * this.zoom;
  }
  build() {
    Stack({ alignContent: Alignment.TopStart }) {
      ForEach(this.poles, (pole: MapPoleState) => {
        Row() {
          Rect().fill(MapPoleStatus.color(pole.first)).width('50%').height('100%')
          Rect().fill(MapPoleStatus.color(pole.second)).width('50%').height('100%')
        }.id(`mapPole-${pole.id}`).width(28 * this.unit()).height(34 * this.unit())
          .opacity(1 - this.transparency / 100).rotate({ angle: pole.angle })
          .position({ x: this.point(pole).x - 14 * this.unit(), y: this.point(pole).y - 17 * this.unit() })
          .accessibilityText(`${CampusMapLocations.find(pole.stationId)?.name} 插座${pole.serial}${MapPoleStatus.label(pole.first)}，插座${pole.serial + 1}${MapPoleStatus.label(pole.second)}`)
          .hitTestBehavior(HitTestMode.None)
      }, (pole: MapPoleState) => pole.id)
      Column({ space: 5 }) {
        Row({ space: 6 }) {
          Text('● 空闲').fontColor('#28CD68').fontSize(10)
          Text('● 占用').fontColor('#FF453A').fontSize(10)
          Text('● 故障').fontColor('#D9A000').fontSize(10)
          Text('● 未确认').fontColor(this.theme.textSecondary).fontSize(10)
          Blank().layoutWeight(1)
          Button('刷新').id('mapStatusRefresh').width(54).height(28).fontSize(11).padding({ left: 4, right: 4 })
            .enabled(!this.loading && this.total > 0).onClick(() => this.refresh(true))
        }.width('100%')
        Text('当前配置 · 左奇右偶 · ' + (!this.total ? '暂无地图点位' : this.loading ? `更新 ${this.completed}/${this.total} 站 · ${this.elapsed}秒` :
          this.failed ? `${this.failed}站未更新` : '每15秒更新，过期变灰'))
          .id('mapStatusProgress').fontSize(10).fontColor(this.theme.textSecondary).width('100%').maxLines(2)
      }.id('mapStatusPanel').padding(10).borderRadius(ShapeTokens.CARD).backgroundColor(FloatingSurface.color(this.theme, this.hdsImmersiveEnabled))
          .backgroundBlurStyle(FloatingSurface.blur(this.hdsImmersiveEnabled), { colorMode: FloatingSurface.mode(this.theme) })
        .width(Math.max(240, this.viewWidth - 32)).position({ x: 16, y: this.topOffset })
    }.width('100%').height('100%').hitTestBehavior(HitTestMode.Transparent)
  }
}
