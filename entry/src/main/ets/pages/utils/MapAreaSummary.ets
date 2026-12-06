import { ApiConfig } from '../ApiConfig';
import { StationSnapshot } from '../services/OutletDetails';

export interface MapAreaStation {
  stationId: number;
  stationName: string;
  areaId: string;
  areaName: string;
}

export interface MapAreaSummaryRow {
  areaId: string;
  areaName: string;
  stationIds: number[];
  free: number;
  occupied: number;
  broken: number;
  unknown: number;
  // Known socket count, including historical sockets whose state is now unknown.
  // Never infer socket counts for stations that have not returned a snapshot.
  total: number;
  confirmedStations: number;
  stationCount: number;
  missingStations: number;
  staleStations: number;
}

export class MapAreaSummary {
  static build(stations: MapAreaStation[], snapshots: StationSnapshot[], now: number, validFor: number = ApiConfig.STATION_CONFIRM_DURATION): MapAreaSummaryRow[] {
    const groups = new Map<string, MapAreaSummaryRow>();
    const seen = new Set<number>();
    const latest = new Map<number, StationSnapshot>();
    snapshots.forEach(snapshot => {
      const previous = latest.get(snapshot.station.id);
      if (!previous || snapshot.fetchedAt >= previous.fetchedAt) latest.set(snapshot.station.id, snapshot);
    });
    stations.forEach(station => {
      if (seen.has(station.stationId)) return;
      seen.add(station.stationId);
      let group = groups.get(station.areaId);
      if (!group) {
        group = { areaId: station.areaId, areaName: station.areaName, stationIds: [],
          free: 0, occupied: 0, broken: 0, unknown: 0, total: 0,
          confirmedStations: 0, stationCount: 0, missingStations: 0, staleStations: 0 };
        groups.set(station.areaId, group);
      }
      group.stationIds.push(station.stationId);
      group.stationCount++;
      const snapshot = latest.get(station.stationId);
      if (!snapshot) { group.missingStations++; return; }
      const valid = snapshot.confirmed && !snapshot.fromDisk && Number.isFinite(snapshot.fetchedAt) &&
        now >= snapshot.fetchedAt && now - snapshot.fetchedAt < validFor;
      if (valid) group.confirmedStations++;
      else group.staleStations++;
      group.total += snapshot.station.outlets.length;
      for (const outlet of snapshot.station.outlets) {
        if (!valid) group.unknown++;
        else if (outlet.status === 1) group.free++;
        else if (outlet.status === 2) group.occupied++;
        else if (outlet.status === 3) group.broken++;
        else group.unknown++;
      }
    });
    const result = Array.from(groups.values());
    result.forEach(group => { group.stationIds.sort((a: number, b: number) => a - b); });
    return result.sort((a: MapAreaSummaryRow, b: MapAreaSummaryRow) => a.areaId < b.areaId ? -1 : a.areaId > b.areaId ? 1 : 0);
  }
}
