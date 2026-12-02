import { geoLocationManager } from '@kit.LocationKit';
import { abilityAccessCtrl, common, Permissions } from '@kit.AbilityKit';
import { sensor } from '@kit.SensorServiceKit';
import { display } from '@kit.ArkUI';

export type MapLocationStatus = 'idle' | 'permission' | 'disabled' | 'locating' | 'tracking' | 'stale' | 'unavailable';
export type MapHeadingSource = 'compass' | 'movement' | 'unknown';

export interface MapLocationState {
  status: MapLocationStatus;
  hasFix: boolean;
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
  precise: boolean;
  heading: number;
  headingSource: MapHeadingSource;
  message: string;
  mocked: boolean;
}

const LOCATION_PERMISSIONS: Permissions[] = ['ohos.permission.APPROXIMATELY_LOCATION', 'ohos.permission.LOCATION'];
const FIX_MAX_AGE_MS: number = 30000;
const HEADING_MAX_AGE_MS: number = 3000;

interface MotionAnchor {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

// Only observes while the owning visible map is active. No coordinates are logged or persisted.
export class MapLocationService {
  private state: MapLocationState = MapLocationService.initialState();
  private publishedState?: MapLocationState;
  private generation: number = 0;
  private active: boolean = false;
  private startedAt: number = 0;
  private timer: number = -1;
  private locationCallback?: (location: geoLocationManager.Location) => void;
  private errorCallback?: (error: geoLocationManager.LocationError) => void;
  private enabledCallback?: (enabled: boolean) => void;
  private orientationCallback?: (orientation: sensor.OrientationResponse) => void;
  private compassHeading: number = 0;
  private compassAt: number = 0;
  private movementHeading: number = 0;
  private movementAt: number = 0;
  private movementDerived: boolean = false;
  private motionAnchor?: MotionAnchor;
  private declination: number = 0;
  private declinationAt: number = 0;
  private onChange: (state: MapLocationState) => void;

  constructor(onChange: (state: MapLocationState) => void) { this.onChange = onChange; }

  static initialState(): MapLocationState {
    return { status: 'idle', hasFix: false, latitude: 0, longitude: 0, accuracy: 0, timestamp: 0,
      precise: false, heading: 0, headingSource: 'unknown', message: '点击“我的位置”开启定位', mocked: false };
  }

  async start(context: common.UIAbilityContext, requestPermission: boolean = false): Promise<void> {
    this.stop();
    const generation = this.generation;
    this.active = true;
    this.state = MapLocationService.initialState();
    this.publishedState = undefined;
    this.setStatus('locating', '正在检查位置服务');
    if (!canIUse('SystemCapability.Location.Location.Core')) {
      this.setStatus('unavailable', '当前设备不支持定位');
      return;
    }
    this.enabledCallback = (enabled: boolean): void => {
      if (!this.isCurrent(generation)) return;
      if (!enabled) {
        this.stopTracking();
        this.state.hasFix = false;
        this.setStatus('disabled', '位置服务已关闭，请在系统设置中开启');
      } else {
        this.start(context, false);
      }
    };
    try { geoLocationManager.on('locationEnabledChange', this.enabledCallback); } catch (_) {}
    try {
      if (!geoLocationManager.isLocationEnabled()) {
        this.setStatus('disabled', '位置服务未开启，请在系统设置中开启');
        return;
      }
      const manager = abilityAccessCtrl.createAtManager();
      const token = context.applicationInfo.accessTokenId;
      let approximate = await manager.checkAccessToken(token, LOCATION_PERMISSIONS[0]);
      let precise = await manager.checkAccessToken(token, LOCATION_PERMISSIONS[1]);
      if (!this.isCurrent(generation)) return;
      if (requestPermission && (approximate !== abilityAccessCtrl.GrantStatus.PERMISSION_GRANTED ||
        precise !== abilityAccessCtrl.GrantStatus.PERMISSION_GRANTED)) {
        this.setStatus('permission', '请允许位置权限，以显示你的位置');
        const permission = await manager.requestPermissionsFromUser(context, LOCATION_PERMISSIONS);
        if (!this.isCurrent(generation)) return;
        approximate = permission.authResults[0];
        precise = permission.authResults[1];
      }
      if (approximate !== abilityAccessCtrl.GrantStatus.PERMISSION_GRANTED) {
        this.setStatus('permission', requestPermission ? '未获位置权限，可再次点击“我的位置”或在系统设置中允许' : '点击“我的位置”允许位置权限');
        return;
      }
      this.state.precise = precise === abilityAccessCtrl.GrantStatus.PERMISSION_GRANTED;
      if (!geoLocationManager.isLocationEnabled()) {
        this.setStatus('disabled', '位置服务已关闭，请在系统设置中开启');
        return;
      }
      this.subscribe(generation);
    } catch (_) {
      if (this.isCurrent(generation)) this.setStatus('unavailable', '定位暂不可用，点击“我的位置”重试');
    }
  }

  stop(): void {
    this.active = false;
    this.generation++;
    this.stopTracking();
    if (this.enabledCallback) {
      try { geoLocationManager.off('locationEnabledChange', this.enabledCallback); } catch (_) {}
      this.enabledCallback = undefined;
    }
  }

  private isCurrent(generation: number): boolean { return this.active && generation === this.generation; }

  private setStatus(status: MapLocationStatus, message: string): void {
    this.state.status = status;
    this.state.message = message;
    if (status !== 'tracking') {
      this.state.heading = 0;
      this.state.headingSource = 'unknown';
    }
    this.publish();
  }

  private publish(): void {
    if (!this.active) return;
    const previous = this.publishedState;
    const current = this.state;
    if (previous && previous.status === current.status && previous.hasFix === current.hasFix &&
      previous.latitude === current.latitude && previous.longitude === current.longitude &&
      previous.accuracy === current.accuracy && previous.timestamp === current.timestamp &&
      previous.precise === current.precise && previous.heading === current.heading &&
      previous.headingSource === current.headingSource && previous.message === current.message &&
      previous.mocked === current.mocked) return;
    this.publishedState = { status: current.status, hasFix: current.hasFix, latitude: current.latitude,
      longitude: current.longitude, accuracy: current.accuracy, timestamp: current.timestamp, precise: current.precise,
      heading: current.heading, headingSource: current.headingSource, message: current.message, mocked: current.mocked };
    this.onChange(this.publishedState);
  }

  private subscribe(generation: number): void {
    this.startedAt = Date.now();
    this.setStatus('locating', this.state.precise ? '正在获取当前位置…' : '正在获取大致位置，开启精确位置可提高准确度');
    const locationCallback: (location: geoLocationManager.Location) => void = (location: geoLocationManager.Location): void => {
      if (this.isCurrent(generation) && this.locationCallback === locationCallback) this.acceptLocation(location, generation);
    };
    this.locationCallback = locationCallback;
    const errorCallback: (error: geoLocationManager.LocationError) => void = (error: geoLocationManager.LocationError): void => {
      if (!this.isCurrent(generation) || this.errorCallback !== errorCallback) return;
      if (error === geoLocationManager.LocationError.LOCATING_FAILED_LOCATION_PERMISSION_DENIED ||
        error === geoLocationManager.LocationError.LOCATING_FAILED_BACKGROUND_PERMISSION_DENIED) {
        this.stopTracking();
        this.state.hasFix = false;
        this.setStatus('permission', '位置权限不可用，请在系统设置中允许');
      } else if (error === geoLocationManager.LocationError.LOCATING_FAILED_LOCATION_SWITCH_OFF) {
        this.stopTracking();
        this.state.hasFix = false;
        this.setStatus('disabled', '位置服务已关闭，请在系统设置中开启');
      } else {
        this.setStatus(this.state.hasFix ? 'stale' : 'unavailable', '暂未获取新位置，正在重试…');
      }
    };
    this.errorCallback = errorCallback;
    try {
      try { geoLocationManager.on('locationError', this.errorCallback); } catch (_) {}
      const request: geoLocationManager.ContinuousLocationRequest = {
        interval: 1, locationScenario: geoLocationManager.UserActivityScenario.NAVIGATION
      };
      geoLocationManager.on('locationChange', request, this.locationCallback);
    } catch (_) {
      this.stopTracking();
      this.setStatus('unavailable', '无法启动定位，点击“我的位置”重试');
      return;
    }
    this.subscribeCompass(generation);
    this.timer = setInterval(() => { if (this.isCurrent(generation)) this.checkFreshness(); }, 1000);
  }

  private subscribeCompass(generation: number): void {
    if (!canIUse('SystemCapability.Sensors.Sensor')) return;
    const orientationCallback: (orientation: sensor.OrientationResponse) => void = (orientation: sensor.OrientationResponse): void => {
      if (!this.isCurrent(generation) || this.orientationCallback !== orientationCallback) return;
      if (!Number.isFinite(orientation.alpha) || !Number.isFinite(orientation.accuracy) ||
        orientation.accuracy < sensor.SensorAccuracy.ACCURACY_MEDIUM) {
        this.compassAt = 0;
      } else {
        let rotation = 0;
        try { rotation = display.getDefaultDisplaySync().orientation * 90; } catch (_) {}
        this.compassHeading = this.normalize(orientation.alpha - rotation);
        this.compassAt = Date.now();
      }
      this.updateHeading();
    };
    this.orientationCallback = orientationCallback;
    try { sensor.on(sensor.SensorId.ORIENTATION, this.orientationCallback, { interval: 100000000 }); }
    catch (_) { this.orientationCallback = undefined; }
  }

  private acceptLocation(location: geoLocationManager.Location, generation: number): void {
    const now = Date.now();
    // SDK UTC timestamps are milliseconds; repeated/old cached fixes must not renew freshness.
    if (!Number.isFinite(location.latitude) || Math.abs(location.latitude) > 90 ||
      !Number.isFinite(location.longitude) || Math.abs(location.longitude) > 180 ||
      !Number.isFinite(location.accuracy) || location.accuracy < 0 ||
      !Number.isFinite(location.timeStamp) || location.timeStamp <= 0 ||
      now - location.timeStamp > FIX_MAX_AGE_MS || location.timeStamp - now > 10000 ||
      location.timeStamp <= this.state.timestamp) return;
    this.state.latitude = location.latitude;
    this.state.longitude = location.longitude;
    this.state.accuracy = location.accuracy;
    this.state.timestamp = location.timeStamp;
    this.state.hasFix = true;
    this.state.mocked = location.isFromMock === true;
    this.state.status = 'tracking';
    this.state.message = this.state.precise ? (location.accuracy > 0 ? `定位精度约 ${Math.ceil(location.accuracy)} 米` : '已获取位置，精度暂未知') : '大致位置，开启精确位置可提高准确度';
    // Keep a measured course briefly across stationary/no-speed fixes; receiving another fix cannot renew its age.
    if (!this.movementDerived || now - this.movementAt > HEADING_MAX_AGE_MS) {
      this.movementAt = 0;
      this.movementDerived = false;
    }
    const hasMovingBearing = Number.isFinite(location.speed) && location.speed >= 0.8 && location.accuracy > 0 && location.accuracy <= 50 &&
      Number.isFinite(location.direction) && location.direction >= 0 && location.direction <= 360 &&
      (location.speedAccuracy === undefined || (location.speedAccuracy >= 0 && location.speedAccuracy < location.speed)) &&
      (location.directionAccuracy === undefined || (location.directionAccuracy >= 0 && location.directionAccuracy <= 45));
    if (hasMovingBearing) {
      this.movementHeading = this.normalize(location.direction);
      this.movementAt = now;
      this.movementDerived = false;
    }
    this.updateMovementFromDisplacement(location, now, hasMovingBearing);
    this.updateHeading();
    if (this.declinationAt === 0 || now - this.declinationAt > 300000) {
      this.declinationAt = now;
      this.updateDeclination(location, generation);
    }
  }

  private async updateDeclination(location: geoLocationManager.Location, generation: number): Promise<void> {
    try {
      const result = await sensor.getGeomagneticInfo({ latitude: location.latitude, longitude: location.longitude,
        altitude: Number.isFinite(location.altitude) ? location.altitude : 0 }, Date.now());
      if (this.isCurrent(generation) && Number.isFinite(result.deflectionAngle)) {
        this.declination = result.deflectionAngle;
        this.updateHeading();
      }
    } catch (_) {}
  }

  private normalize(angle: number): number { return ((angle % 360) + 360) % 360; }

  private updateMovementFromDisplacement(location: geoLocationManager.Location, now: number, hasMovingBearing: boolean): void {
    // Unknown accuracy has no bounded uncertainty disk: never use it to infer a course, even after a large move.
    if (location.accuracy <= 0) {
      this.motionAnchor = undefined;
      this.movementAt = 0;
      this.movementDerived = false;
      return;
    }
    const current: MotionAnchor = { latitude: location.latitude, longitude: location.longitude,
      accuracy: location.accuracy, timestamp: location.timeStamp };
    const previous = this.motionAnchor;
    if (!previous || hasMovingBearing || current.timestamp - previous.timestamp > FIX_MAX_AGE_MS) {
      this.motionAnchor = current;
      return;
    }
    const elapsed = (current.timestamp - previous.timestamp) / 1000;
    if (elapsed < 0.5) return;
    const rad = Math.PI / 180;
    const first = previous.latitude * rad;
    const second = current.latitude * rad;
    const deltaLat = second - first;
    const deltaLon = (current.longitude - previous.longitude) * rad;
    const haversine = Math.sin(deltaLat / 2) ** 2 + Math.cos(first) * Math.cos(second) * Math.sin(deltaLon / 2) ** 2;
    const distance = 6371000 * 2 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, haversine))));
    // Drift within either uncertainty disk is not reliable evidence of a walking direction.
    if (distance <= Math.max(5, previous.accuracy + current.accuracy)) return;
    this.motionAnchor = current;
    const speed = distance / elapsed;
    if (speed < 0.8 || speed > 70) {
      this.movementAt = 0;
      this.movementDerived = false;
      return;
    }
    const bearing = Math.atan2(Math.sin(deltaLon) * Math.cos(second),
      Math.cos(first) * Math.sin(second) - Math.sin(first) * Math.cos(second) * Math.cos(deltaLon)) / rad;
    this.movementHeading = this.normalize(bearing);
    this.movementAt = now;
    this.movementDerived = true;
  }

  private updateHeading(): void {
    const now = Date.now();
    this.state.heading = 0;
    this.state.headingSource = 'unknown';
    if (this.state.status === 'tracking' && now - this.state.timestamp <= FIX_MAX_AGE_MS) {
      // Emulator orientation may report a constant north; mock locations use an explicit moving bearing instead.
      if (!this.state.mocked && this.compassAt > 0 && now - this.compassAt <= HEADING_MAX_AGE_MS) {
        this.state.heading = this.normalize(this.compassHeading + this.declination);
        this.state.headingSource = 'compass';
      } else if (this.movementAt > 0 && now - this.movementAt <= HEADING_MAX_AGE_MS) {
        this.state.heading = this.movementHeading;
        this.state.headingSource = 'movement';
      }
    }
    this.publish();
  }

  private checkFreshness(): void {
    if (this.state.hasFix && Date.now() - this.state.timestamp > FIX_MAX_AGE_MS) {
      this.setStatus('stale', '位置已超过 30 秒未更新，正在重新获取…');
    } else if (!this.state.hasFix && Date.now() - this.startedAt > 12000) {
      this.setStatus('unavailable', '仍未获取位置，请检查信号或移至室外');
    } else {
      this.updateHeading();
    }
  }

  private stopTracking(): void {
    if (this.timer !== -1) clearInterval(this.timer);
    this.timer = -1;
    if (this.locationCallback) {
      try { geoLocationManager.off('locationChange', this.locationCallback); } catch (_) {}
      this.locationCallback = undefined;
    }
    if (this.errorCallback) {
      try { geoLocationManager.off('locationError', this.errorCallback); } catch (_) {}
      this.errorCallback = undefined;
    }
    if (this.orientationCallback) {
      try { sensor.off(sensor.SensorId.ORIENTATION, this.orientationCallback); } catch (_) {}
      this.orientationCallback = undefined;
    }
    this.compassAt = 0;
    this.movementAt = 0;
    this.movementDerived = false;
    this.motionAnchor = undefined;
    this.declination = 0;
    this.declinationAt = 0;
  }
}
