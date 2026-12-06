import { CampusStationCatalog, CampusCatalogStation } from '../services/CampusStationCatalog';
import { MapAreaSummary, MapAreaSummaryRow } from '../utils/MapAreaSummary';
import { SystemMaterials } from '../theme/SystemMaterials';
import { OutletDetail } from '../ChargerModels';
import { ApiConfig } from '../ApiConfig';
import { ShapeTokens } from '../theme/ShapeTokens';
import { FloatingSurface } from '../theme/FloatingSurface';
import { StationService, StationLoadProgress, StationSnapshot } from '../services/StationService';
import { CampusMapLocations } from '../utils/CampusMapLocations';
import { MapPoleStatus, MapPoleState } from '../utils/MapPoleStatus';
import { MapViewport, MapScreenPoint } from '../utils/MapViewport';
import { ThemeManager, ThemeColors } from '../theme/ThemeManager';

interface AreaPlacement { id: string; x: number; y: number; }

@Component
export struct MapStatusOverlay {
  @Prop @Watch('sync') isActive: boolean = false;
  @Prop @Watch('sync') campusMode: boolean = false;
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
  @State now: number = Date.now();
  @State roster: CampusCatalogStation[] = [];
  @State summaries: MapAreaSummaryRow[] = [];
  @State readings: StationSnapshot[] = [];
  @State discovering: boolean = false;
  @State catalogError: boolean = false;
  @State catalogProgress: string = '';
  @State showAreas: boolean = false;
  @State selectedArea: string = '';
  private loadedCampus: boolean = false;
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
    const signature = String(this.campusMode) + ':' + Array.from(new Set(this.stationIds)).sort((a: number, b: number) => a - b).join(',');
    if (!this.appeared || !this.isActive || signature !== this.signature) {
      this.version++;
      if (this.timer !== -1) clearInterval(this.timer);
      this.timer = -1;
      this.loading = false;
      this.discovering = false;
      if (signature !== this.signature) {
        this.roster = []; this.readings = []; this.loadedCampus = false;
        this.total = 0; this.completed = 0; this.failed = 0;
        this.showAreas = false; this.selectedArea = ''; this.catalogError = false;
      }
      this.signature = signature;
    }
    if (!this.appeared || !this.isActive || this.timer !== -1) return;
    if (!this.campusMode) this.roster = Array.from(new Set(this.stationIds)).map((id: number): CampusCatalogStation => {
      const point = CampusMapLocations.find(id);
      return { stationId: id, stationName: point?.name || `站点 ${id}`, address: '',
        areaId: point ? CampusMapLocations.isStreetConfig([id]) ? 'street' : 'main-c' : 'other',
        areaName: point ? CampusMapLocations.isStreetConfig([id]) ? '商业街' : '主楼C区' : '未标定站点' };
    });
    this.updatePoles();
    this.refresh(false);
    this.timer = setInterval(() => {
      this.updatePoles();
      this.elapsed = Math.floor((Date.now() - this.lastStarted) / 1000);
      if (!this.loading && Date.now() - this.lastStarted >= 15000) this.refresh(false);
    }, 1000);
  }
  private updatePoles(): void {
    this.now = Date.now();
    this.roster.forEach(station => {
      const snapshot = StationService.getSnapshot(station.stationId, station.stationName);
      const existing = this.readings.find(row => row.station.id === station.stationId);
      if (snapshot && (!existing || snapshot.fetchedAt > existing.fetchedAt)) {
        this.readings = this.readings.filter(row => row.station.id !== station.stationId).concat([snapshot]);
      }
    });
    this.poles = MapPoleStatus.build(this.roster.map(row => row.stationId), this.readings, Date.now());
    this.summaries = MapAreaSummary.build(this.roster, this.readings, Date.now());
  }
  private async refresh(manual: boolean): Promise<void> {
    if (this.loading || !this.appeared || !this.isActive) return;
    const version = this.version;
    const proceed = (): boolean => this.appeared && this.isActive && version === this.version;
    this.loading = true; this.completed = 0; this.failed = 0; this.elapsed = 0;
    this.lastStarted = Date.now();
    try {
      if (this.campusMode && (!this.loadedCampus || manual)) {
        this.discovering = true; this.catalogError = false; this.catalogProgress = '正在查找全校站点';
        try {
          const stations = await CampusStationCatalog.load(manual, proceed, (page: number, count: number) => {
            if (proceed()) this.catalogProgress = `目录第${page}页 · 已找到${count}站`;
          });
          if (!proceed()) return;
          this.roster = stations; this.loadedCampus = true;
          const ids = new Set(stations.map(station => station.stationId));
          this.readings = this.readings.filter(row => ids.has(row.station.id));
        } catch (_) {
          if (!proceed()) return;
          this.catalogError = true;
          if (!this.roster.length) return;
        } finally { if (proceed()) this.discovering = false; }
      }
      if (!proceed()) return;
      const config: Record<string, number> = {};
      this.roster.forEach(station => { config[`${station.stationName} #${station.stationId}`] = station.stationId; });
      this.total = this.roster.length;
      this.updatePoles();
      if (!this.total) return;
      await StationService.fetchStationsForConfig(config, (step: StationLoadProgress) => {
        if (!proceed()) return;
        this.completed = step.completed; this.failed = step.failed;
        if (step.station && step.fetchedAt !== undefined) {
          const snapshot: StationSnapshot = { station: step.station, fetchedAt: step.fetchedAt,
            generation: step.generation || 0, confirmed: true, fromDisk: false };
          this.readings = this.readings.filter(row => row.station.id !== step.stationId).concat([snapshot]);
        } else {
          this.readings = this.readings.map((row: StationSnapshot): StationSnapshot => row.station.id === step.stationId ? { station: row.station, fetchedAt: row.fetchedAt, generation: row.generation, confirmed: false, fromDisk: row.fromDisk } : row);
        }
        this.updatePoles();
      }, true, proceed, manual);
    } catch (_) {
      if (proceed()) {
        this.failed = this.total;
        this.readings = this.readings.map((row: StationSnapshot): StationSnapshot => {
          return { station: row.station, fetchedAt: row.fetchedAt, generation: row.generation, confirmed: false, fromDisk: row.fromDisk };
        });
      }
    } finally {
      if (proceed()) { this.loading = false; this.discovering = false; this.updatePoles(); }
    }
  }
  private areaPoint(id: string): MapScreenPoint | undefined {
    // Region-level anchors read from the map's building labels, never API GPS.
    // Unlabelled colleges/dorms remain in the complete region list until surveyed.
    let x = 0; let y = 0;
    if (id === 'street') { x = 2940; y = 1140; }
    else if (id === 'main-c') { x = 2020; y = 4100; }
    else if (id === 'research') { x = 1460; y = 2550; }
    else if (id === 'innovation' || id === 'innovation-d') { x = 1160; y = id === 'innovation' ? 3430 : 3660; }
    else if (id === 'basic') { x = 2700; y = 2970; }
    else if (id === 'liren') { x = 3160; y = 3590; }
    else if (id === 'startup') { x = 3300; y = 4910; }
    else if (id === 'logistics') { x = 3910; y = 5240; }
    else if (id === 'student-dining') { x = 3970; y = 2400; }
    else if (id === 'westgate') { x = 1250; y = 2220; }
    else return undefined;
    return MapViewport.point(this.viewWidth, this.viewHeight, this.imageWidth, this.imageHeight,
      x / 5560, y / 6770, this.zoom, this.offsetX, this.offsetY, this.pixelRatio);
  }
  private placements(): AreaPlacement[] {
    const result: AreaPlacement[] = [];
    const width: number = this.campusMode && this.zoom < 2 ? 76 : 96;
    const height: number = this.campusMode && this.zoom < 2 ? 38 : 58;
    for (const area of this.summaries) {
      const point = this.areaPoint(area.areaId);
      if (!point || point.x < 0 || point.x > this.viewWidth || point.y < this.topOffset + 100 || point.y > this.viewHeight - 100) continue;
      const x = Math.max(8, Math.min(this.viewWidth - width - 8, point.x - width / 2));
      for (const shift of [0, -height - 4, height + 4, -2 * (height + 4), 2 * (height + 4)]) {
        const y = point.y - height / 2 + shift;
        if (y < this.topOffset + 100 || y + height > this.viewHeight - 100) continue;
        if (x + width > this.viewWidth - 80 && y + height > this.viewHeight - 300) continue;
        if (result.some(other => Math.abs(other.x - x) < width + 4 && Math.abs(other.y - y) < height + 4)) continue;
        result.push({ id: area.areaId, x, y }); break;
      }
    }
    return result;
  }
  private areaX(id: string): number { return this.placements().find(item => item.id === id)?.x || 0; }
  private areaY(id: string): number { return this.placements().find(item => item.id === id)?.y || 0; }
  private areaVisible(id: string): boolean { return this.placements().some(item => item.id === id); }
  private summaryText(area: MapAreaSummaryRow): string {
    return area.confirmedStations > 0 ? `● ${area.free} 空闲 · ${area.occupied} 占用 · ${area.broken} 故障` : '空闲 — · 占用 — · 故障 —';
  }
  private coverage(area: MapAreaSummaryRow): string {
    return `${area.confirmedStations}/${area.stationCount}站已确认${area.unknown > 0 ? ` · ${area.unknown}插座未确认` : ''}`;
  }
  private openArea(id: string): void { this.selectedArea = id; this.showAreas = true; }
  private selectedStations(): CampusCatalogStation[] { return this.roster.filter(station => station.areaId === this.selectedArea); }
  private reading(id: number): StationSnapshot | undefined { return this.readings.find(row => row.station.id === id); }
  private fresh(id: number): boolean {
    const row = this.reading(id);
    return !!row && row.confirmed && !row.fromDisk && this.now >= row.fetchedAt && this.now - row.fetchedAt < ApiConfig.STATION_CONFIRM_DURATION;
  }
  @Builder
  areaSheet() {
    Column({ space: 12 }) {
      Row() {
        Text(this.selectedArea ? this.roster.find(row => row.areaId === this.selectedArea)?.areaName || '充电区' : '充电区汇总')
          .fontSize(18).fontWeight(FontWeight.Bold).fontColor(this.theme.textPrimary).layoutWeight(1)
        if (this.selectedArea) { Button('全部区域').id('mapAreasBack').fontSize(12).width(76).height(32).padding({ left: 6, right: 6 }).onClick(() => { this.selectedArea = ''; }) }
      }.width('100%').padding({ right: 44 })
      Text(this.campusMode ? `清水河校区 · ${this.roster.length}站 · ${this.summaries.length}区` : '当前配置内的站点汇总')
        .fontSize(12).fontColor(this.theme.textSecondary).width('100%')
      List({ space: 10 }) {
        if (!this.selectedArea) {
          ForEach(this.summaries, (area: MapAreaSummaryRow) => {
            ListItem() {
              Column({ space: 5 }) {
                Text(area.areaName + '  ›').fontSize(14).fontWeight(FontWeight.Medium).fontColor(this.theme.textPrimary).width('100%')
                Text(this.summaryText(area)).fontSize(12).fontColor(this.theme.textPrimary).width('100%')
                Text(this.coverage(area) + (this.areaPoint(area.areaId) ? '' : ' · 位置待标定')).fontSize(11).fontColor(this.theme.textSecondary).width('100%')
              }.padding(12).width('100%').borderRadius(ShapeTokens.CARD).backgroundColor(this.theme.secondaryBackground)
                .id(`areaList-${area.areaId}`).onClick(() => { this.selectedArea = area.areaId; })
            }
          }, (area: MapAreaSummaryRow) => `${area.areaId}:${area.free}:${area.occupied}:${area.broken}:${area.unknown}:${area.confirmedStations}:${area.stationCount}`)
        } else {
          ForEach(this.selectedStations(), (station: CampusCatalogStation) => {
            ListItem() {
              Column({ space: 6 }) {
                Text(station.stationName).fontSize(14).fontWeight(FontWeight.Medium).fontColor(this.theme.textPrimary).width('100%')
                Text(this.fresh(station.stationId) ? `已更新 · ${new Date(this.reading(station.stationId)?.fetchedAt || 0).toLocaleTimeString()}` : '未确认 · 等待更新')
                  .fontSize(11).fontColor(this.theme.textSecondary).width('100%')
                Flex({ wrap: FlexWrap.Wrap }) {
                  ForEach(this.reading(station.stationId)?.station.outlets || [], (outlet: OutletDetail) => {
                    Text(`● ${outlet.serial} ${MapPoleStatus.label(this.fresh(station.stationId) ? outlet.status : 0)}`)
                      .fontSize(12).fontColor(MapPoleStatus.color(this.fresh(station.stationId) ? outlet.status : 0))
                      .margin({ right: 12, bottom: 6 })
                  }, (outlet: OutletDetail) => `${outlet.serial}:${outlet.status}`)
                }.width('100%')
              }.padding(12).width('100%').borderRadius(ShapeTokens.CARD).backgroundColor(this.theme.secondaryBackground)
            }
          }, (station: CampusCatalogStation) => `${station.stationId}:${station.stationName}`)
        }
      }.layoutWeight(1).width('100%')
    }.padding(20).width('100%').height('100%')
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
      }, (pole: MapPoleState) => `${pole.id}:${pole.first}:${pole.second}`)
      ForEach(this.summaries, (area: MapAreaSummaryRow) => {
        if (this.areaVisible(area.areaId)) {
          Line().width(this.viewWidth).height(this.viewHeight)
            .startPoint([this.areaPoint(area.areaId)?.x || 0, this.areaPoint(area.areaId)?.y || 0])
            .endPoint([this.areaX(area.areaId) + (this.campusMode && this.zoom < 2 ? 38 : 48), this.areaY(area.areaId) + 20])
            .stroke(this.theme.textSecondary).strokeWidth(1).opacity(0.5).hitTestBehavior(HitTestMode.None)
          Column({ space: 3 }) {
            Text(area.areaName).fontSize(this.campusMode && this.zoom < 2 ? 9 : 11).fontWeight(FontWeight.Medium).fontColor(this.theme.textPrimary).maxLines(1)
            Text(`● ${area.confirmedStations > 0 ? area.free : '—'} 空闲  ›`).fontSize(this.campusMode && this.zoom < 2 ? 10 : 11).fontColor(this.theme.success)
            if (!this.campusMode || this.zoom >= 2) { Text(`${area.confirmedStations}/${area.stationCount}站`).fontSize(9).fontColor(this.theme.textSecondary) }
          }.width(this.campusMode && this.zoom < 2 ? 76 : 96).padding(6).borderRadius(ShapeTokens.CONTROL)
            .backgroundColor(FloatingSurface.color(this.theme, this.hdsImmersiveEnabled))
            .backgroundBlurStyle(FloatingSurface.blur(this.hdsImmersiveEnabled), { colorMode: FloatingSurface.mode(this.theme) })
            .position({ x: this.areaX(area.areaId), y: this.areaY(area.areaId) }).id(`mapArea-${area.areaId}`)
            .onClick(() => this.openArea(area.areaId))
        }
      }, (area: MapAreaSummaryRow) => `${area.areaId}:${area.free}:${area.occupied}:${area.broken}:${area.unknown}:${area.confirmedStations}:${area.stationCount}`)
      Column({ space: 5 }) {
        Row({ space: 6 }) {
          Text('● 空闲').fontColor('#28CD68').fontSize(10)
          Text('● 占用').fontColor('#FF453A').fontSize(10)
          Text('● 故障').fontColor('#D9A000').fontSize(10)
          Text('● 未确认').fontColor(this.theme.textSecondary).fontSize(10)
          Blank().layoutWeight(1)
          Button('刷新').id('mapStatusRefresh').width(54).height(28).fontSize(11).padding({ left: 4, right: 4 })
            .enabled(!this.loading && (this.campusMode || this.total > 0)).onClick(() => this.refresh(true))
        }.width('100%')
        Row({ space: 4 }) {
          Text(this.discovering ? `${this.catalogProgress} · ${this.elapsed}秒` : this.catalogError ? '目录更新失败 · 点击刷新重试' : this.loading ? `更新 ${this.completed}/${this.total}站 · ${this.elapsed}秒` :
            `${this.campusMode ? '全校' : '当前配置'} · ${this.total}站${this.failed ? ` · ${this.failed}站未更新` : ' · 每15秒更新'}`)
            .id('mapStatusProgress').fontSize(10).fontColor(this.theme.textSecondary).layoutWeight(1).maxLines(2)
          Button(`区域 ${this.summaries.length}`).id('mapAreasButton').height(28).fontSize(11).padding({ left: 6, right: 6 })
            .enabled(this.summaries.length > 0).onClick(() => this.openArea(''))
        }.width('100%')
        if (this.campusMode) {
          Text('区域概览 · 点区域查看全部插座 · 未标定区见列表').fontSize(9).fontColor(this.theme.textSecondary).width('100%')
        }
      }.id('mapStatusPanel').padding(10).borderRadius(ShapeTokens.CARD).backgroundColor(FloatingSurface.color(this.theme, this.hdsImmersiveEnabled))
          .backgroundBlurStyle(FloatingSurface.blur(this.hdsImmersiveEnabled), { colorMode: FloatingSurface.mode(this.theme) })
        .width(Math.max(240, this.viewWidth - 32)).position({ x: 16, y: this.topOffset })
    }.width('100%').height('100%').hitTestBehavior(HitTestMode.Transparent)
      .bindSheet($$this.showAreas, this.areaSheet(), { height: SheetSize.LARGE, showClose: true, dragBar: true,
        systemMaterial: SystemMaterials.overlay(this.hdsImmersiveEnabled), backgroundColor: SystemMaterials.enabled(this.hdsImmersiveEnabled) ? undefined : this.theme.cardBackground })
  }
}
