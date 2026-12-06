import { CampusMapExtended } from './CampusMapExtended';
// 与当前 5560×6770 map.jpg 的绿色站号逐一核对；坐标为图内比例，不是 GPS。
export interface CampusMapCoordinate {
  x: number;
  y: number;
}

export interface CampusMapPoint {
  stationId: number;
  name: string;
  x: number;
  y: number;
}

const STREET_POINTS: CampusMapPoint[] = [
  { stationId: 56934, name: '商业街1号', x: 2485 / 5560, y: 940 / 6770 },
  { stationId: 56924, name: '商业街2号', x: 2627 / 5560, y: 990 / 6770 },
  { stationId: 56929, name: '商业街3号', x: 2649 / 5560, y: 934 / 6770 },
  { stationId: 56922, name: '商业街4号', x: 2506 / 5560, y: 883 / 6770 },
  { stationId: 51641, name: '商业街5号', x: 2446 / 5560, y: 754 / 6770 },
  { stationId: 67951, name: '商业街6号', x: 2554 / 5560, y: 757 / 6770 },
  { stationId: 120161, name: '商业街7号', x: 2701 / 5560, y: 805 / 6770 },
  { stationId: 120170, name: '商业街8号', x: 2679 / 5560, y: 866 / 6770 },
  { stationId: 88939, name: '商业街9号', x: 2530 / 5560, y: 820 / 6770 },
  { stationId: 252437, name: '商业街10号', x: 2403 / 5560, y: 1012 / 6770 },
  { stationId: 252403, name: '商业街11号', x: 2382 / 5560, y: 1065 / 6770 },
  { stationId: 252348, name: '商业街12号', x: 2362 / 5560, y: 1116 / 6770 },
  { stationId: 252755, name: '商业街13号', x: 2342 / 5560, y: 1167 / 6770 },
  { stationId: 252339, name: '商业街14号', x: 2322 / 5560, y: 1218 / 6770 },
  { stationId: 252463, name: '商业街15号', x: 2302 / 5560, y: 1270 / 6770 },
  { stationId: 172650, name: '商业街16号', x: 2282 / 5560, y: 1322 / 6770 },
  { stationId: 165008, name: '商业街17号', x: 2262 / 5560, y: 1373 / 6770 },
  { stationId: 164998, name: '商业街18号', x: 2242 / 5560, y: 1425 / 6770 },
  { stationId: 165000, name: '商业街19号', x: 2222 / 5560, y: 1476 / 6770 }
];

const MAIN_C_POINTS: CampusMapPoint[] = [
  { stationId: 74677, name: '主楼C区1号', x: 2351 / 5560, y: 4188 / 6770 },
  { stationId: 74746, name: '主楼C区2号', x: 2285 / 5560, y: 4316 / 6770 },
  { stationId: 74719, name: '主楼C区3号', x: 2378 / 5560, y: 4304 / 6770 }
];

interface CampusMapPoleGroup {
  stationId: number;
  poles: CampusMapCoordinate[];
}

// 商业街10–19号按原图白色数字字形中心重新测量，避免逐行估算的累积偏移。
// 白色 1/3/5/7 各对应一根双插座桩；商业街5号和主楼C区2号按实际分段标注。
const POLE_GROUPS: CampusMapPoleGroup[] = [
  { stationId: 56934, poles: [{ x: 2437 / 5560, y: 919 / 6770 }, { x: 2470 / 5560, y: 932 / 6770 }, { x: 2503 / 5560, y: 944 / 6770 }, { x: 2537 / 5560, y: 956 / 6770 }] },
  { stationId: 56924, poles: [{ x: 2577 / 5560, y: 971 / 6770 }, { x: 2610 / 5560, y: 983 / 6770 }, { x: 2643 / 5560, y: 996 / 6770 }, { x: 2677 / 5560, y: 1009 / 6770 }] },
  { stationId: 56929, poles: [{ x: 2597 / 5560, y: 919 / 6770 }, { x: 2630 / 5560, y: 932 / 6770 }, { x: 2663 / 5560, y: 945 / 6770 }, { x: 2697 / 5560, y: 957 / 6770 }] },
  { stationId: 56922, poles: [{ x: 2457 / 5560, y: 867 / 6770 }, { x: 2490 / 5560, y: 880 / 6770 }, { x: 2524 / 5560, y: 892 / 6770 }, { x: 2557 / 5560, y: 905 / 6770 }] },
  { stationId: 51641, poles: [{ x: 2393 / 5560, y: 905 / 6770 }, { x: 2412 / 5560, y: 855 / 6770 }, { x: 2444 / 5560, y: 768 / 6770 }, { x: 2461 / 5560, y: 718 / 6770 }] },
  { stationId: 67951, poles: [{ x: 2510 / 5560, y: 732 / 6770 }, { x: 2543 / 5560, y: 745 / 6770 }, { x: 2577 / 5560, y: 757 / 6770 }, { x: 2610 / 5560, y: 770 / 6770 }] },
  { stationId: 120161, poles: [{ x: 2650 / 5560, y: 783 / 6770 }, { x: 2683 / 5560, y: 796 / 6770 }, { x: 2717 / 5560, y: 809 / 6770 }, { x: 2750 / 5560, y: 821 / 6770 }] },
  { stationId: 120170, poles: [{ x: 2630 / 5560, y: 834 / 6770 }, { x: 2663 / 5560, y: 847 / 6770 }, { x: 2697 / 5560, y: 860 / 6770 }, { x: 2730 / 5560, y: 873 / 6770 }] },
  { stationId: 88939, poles: [{ x: 2490 / 5560, y: 784 / 6770 }, { x: 2523 / 5560, y: 796 / 6770 }, { x: 2557 / 5560, y: 809 / 6770 }, { x: 2590 / 5560, y: 821 / 6770 }] },
  { stationId: 252437, poles: [{ x: 2351 / 5560, y: 993 / 6770 }, { x: 2386 / 5560, y: 1006 / 6770 }, { x: 2420 / 5560, y: 1019 / 6770 }, { x: 2454 / 5560, y: 1032 / 6770 }] },
  { stationId: 252403, poles: [{ x: 2331 / 5560, y: 1044 / 6770 }, { x: 2366 / 5560, y: 1057 / 6770 }, { x: 2400 / 5560, y: 1070 / 6770 }, { x: 2434 / 5560, y: 1084 / 6770 }] },
  { stationId: 252348, poles: [{ x: 2311 / 5560, y: 1095 / 6770 }, { x: 2346 / 5560, y: 1108 / 6770 }, { x: 2380 / 5560, y: 1122 / 6770 }, { x: 2414 / 5560, y: 1134 / 6770 }] },
  { stationId: 252755, poles: [{ x: 2292 / 5560, y: 1146 / 6770 }, { x: 2327 / 5560, y: 1159 / 6770 }, { x: 2361 / 5560, y: 1172 / 6770 }, { x: 2394 / 5560, y: 1185 / 6770 }] },
  { stationId: 252339, poles: [{ x: 2273 / 5560, y: 1197 / 6770 }, { x: 2308 / 5560, y: 1210 / 6770 }, { x: 2341 / 5560, y: 1223 / 6770 }, { x: 2376 / 5560, y: 1237 / 6770 }] },
  { stationId: 252463, poles: [{ x: 2254 / 5560, y: 1248 / 6770 }, { x: 2289 / 5560, y: 1261 / 6770 }, { x: 2322 / 5560, y: 1274 / 6770 }, { x: 2357 / 5560, y: 1288 / 6770 }] },
  { stationId: 172650, poles: [{ x: 2234 / 5560, y: 1299 / 6770 }, { x: 2269 / 5560, y: 1312 / 6770 }, { x: 2303 / 5560, y: 1325 / 6770 }, { x: 2337 / 5560, y: 1338 / 6770 }] },
  { stationId: 165008, poles: [{ x: 2215 / 5560, y: 1350 / 6770 }, { x: 2250 / 5560, y: 1363 / 6770 }, { x: 2284 / 5560, y: 1376 / 6770 }, { x: 2318 / 5560, y: 1389 / 6770 }] },
  { stationId: 164998, poles: [{ x: 2196 / 5560, y: 1401 / 6770 }, { x: 2231 / 5560, y: 1414 / 6770 }, { x: 2265 / 5560, y: 1427 / 6770 }, { x: 2299 / 5560, y: 1440 / 6770 }] },
  { stationId: 165000, poles: [{ x: 2176 / 5560, y: 1453 / 6770 }, { x: 2211 / 5560, y: 1466 / 6770 }, { x: 2245 / 5560, y: 1479 / 6770 }, { x: 2278 / 5560, y: 1492 / 6770 }] },
  { stationId: 74677, poles: [{ x: 2323 / 5560, y: 4230 / 6770 }, { x: 2343 / 5560, y: 4204 / 6770 }, { x: 2362 / 5560, y: 4177 / 6770 }, { x: 2383 / 5560, y: 4149 / 6770 }] },
  { stationId: 74746, poles: [{ x: 2320 / 5560, y: 4377 / 6770 }, { x: 2253 / 5560, y: 4327 / 6770 }, { x: 2273 / 5560, y: 4299 / 6770 }, { x: 2293 / 5560, y: 4272 / 6770 }] },
  { stationId: 74719, poles: [{ x: 2345 / 5560, y: 4344 / 6770 }, { x: 2365 / 5560, y: 4317 / 6770 }, { x: 2385 / 5560, y: 4289 / 6770 }, { x: 2406 / 5560, y: 4262 / 6770 }] },
];

export class CampusMapLocations {
  static find(stationId: number): CampusMapPoint | undefined {
    const known = STREET_POINTS.find(point => point.stationId === stationId) || MAIN_C_POINTS.find(point => point.stationId === stationId);
    if (known) return known;
    const extended = CampusMapExtended.find(stationId);
    if (!extended || !extended.poles.length) return undefined;
    return { stationId, name: extended.name, x: extended.poles[0].x, y: extended.poles[0].y };
  }

  static findOutlet(stationId: number, serial: number): CampusMapPoint | undefined {
    if (!Number.isInteger(serial) || serial < 1 || serial > 8) return undefined;
    const extended = CampusMapExtended.find(stationId);
    if (extended) {
      const pole = extended.poles[Math.floor((serial - 1) / 2)];
      return pole ? { stationId, name: extended.name, x: pole.x, y: pole.y } : undefined;
    }
    const station = CampusMapLocations.find(stationId);
    const group = POLE_GROUPS.find(item => item.stationId === stationId);
    if (!station || !group) return undefined;
    const pole = group.poles[Math.floor((serial - 1) / 2)];
    return { stationId, name: station.name, x: pole.x, y: pole.y };
  }

  static isStreetConfig(stationIds: number[]): boolean {
    return stationIds.length > 0 && stationIds.every(id => STREET_POINTS.some(point => point.stationId === id));
  }

  static streetCenter(): CampusMapCoordinate {
    return { x: 2468 / 5560, y: 1103 / 6770 };
  }
}
