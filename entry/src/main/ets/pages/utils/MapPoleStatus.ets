import { CampusMapExtended } from './CampusMapExtended';
import { ApiConfig } from '../ApiConfig';
import { CampusMapLocations } from './CampusMapLocations';
import { StationSnapshot } from '../services/OutletDetails';

export interface MapPoleState {
  id: string;
  stationId: number;
  serial: number;
  x: number;
  y: number;
  angle: number;
  first: number;
  second: number;
}

export class MapPoleStatus {
  static color(status: number): string {
    return status === 1 ? '#28CD68' : status === 2 ? '#FF453A' : status === 3 ? '#FFD60A' : '#8E939A';
  }
  static label(status: number): string {
    return status === 1 ? '空闲' : status === 2 ? '占用' : status === 3 ? '故障' : '未确认';
  }
  static build(ids: number[], snapshots: StationSnapshot[], now: number, validFor: number = ApiConfig.STATION_CONFIRM_DURATION): MapPoleState[] {
    const result: MapPoleState[] = [];
    Array.from(new Set(ids)).forEach(id => {
      const snapshot = snapshots.find(item => item.station.id === id);
      const valid = snapshot && snapshot.confirmed && !snapshot.fromDisk && now >= snapshot.fetchedAt && now - snapshot.fetchedAt < validFor;
      for (let serial = 1; serial <= 7; serial += 2) {
        const point = CampusMapLocations.findOutlet(id, serial);
        if (!point) continue;
        const first = valid ? snapshot.station.outlets.find(item => item.serial === serial)?.status || 0 : 0;
        const second = valid ? snapshot.station.outlets.find(item => item.serial === serial + 1)?.status || 0 : 0;
        result.push({ id: `${id}-${serial}`, stationId: id, serial, x: point.x, y: point.y,
          angle: CampusMapExtended.find(id)?.poles[Math.floor((serial - 1) / 2)]?.angle ?? CampusMapExtended.find(id)?.angle ?? (id === 51641 ? -69 : CampusMapLocations.isStreetConfig([id]) ? 21 : -54), first, second });
      }
    });
    return result;
  }
}
