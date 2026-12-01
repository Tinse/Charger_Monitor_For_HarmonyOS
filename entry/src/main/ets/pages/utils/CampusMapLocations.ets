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
  { stationId: 252437, poles: [{ x: 2352 / 5560, y: 995 / 6770 }, { x: 2385 / 5560, y: 1006 / 6770 }, { x: 2420 / 5560, y: 1021 / 6770 }, { x: 2454 / 5560, y: 1033 / 6770 }] },
  { stationId: 252403, poles: [{ x: 2332 / 5560, y: 1047 / 6770 }, { x: 2366 / 5560, y: 1058 / 6770 }, { x: 2400 / 5560, y: 1072 / 6770 }, { x: 2435 / 5560, y: 1083 / 6770 }] },
  { stationId: 252348, poles: [{ x: 2312 / 5560, y: 1099 / 6770 }, { x: 2347 / 5560, y: 1109 / 6770 }, { x: 2382 / 5560, y: 1124 / 6770 }, { x: 2417 / 5560, y: 1135 / 6770 }] },
  { stationId: 252755, poles: [{ x: 2292 / 5560, y: 1150 / 6770 }, { x: 2327 / 5560, y: 1162 / 6770 }, { x: 2362 / 5560, y: 1175 / 6770 }, { x: 2395 / 5560, y: 1188 / 6770 }] },
  { stationId: 252339, poles: [{ x: 2272 / 5560, y: 1202 / 6770 }, { x: 2306 / 5560, y: 1213 / 6770 }, { x: 2341 / 5560, y: 1227 / 6770 }, { x: 2375 / 5560, y: 1240 / 6770 }] },
  { stationId: 252463, poles: [{ x: 2253 / 5560, y: 1254 / 6770 }, { x: 2287 / 5560, y: 1266 / 6770 }, { x: 2321 / 5560, y: 1278 / 6770 }, { x: 2356 / 5560, y: 1291 / 6770 }] },
  { stationId: 172650, poles: [{ x: 2233 / 5560, y: 1305 / 6770 }, { x: 2268 / 5560, y: 1317 / 6770 }, { x: 2302 / 5560, y: 1330 / 6770 }, { x: 2337 / 5560, y: 1343 / 6770 }] },
  { stationId: 165008, poles: [{ x: 2214 / 5560, y: 1357 / 6770 }, { x: 2248 / 5560, y: 1369 / 6770 }, { x: 2283 / 5560, y: 1382 / 6770 }, { x: 2317 / 5560, y: 1395 / 6770 }] },
  { stationId: 164998, poles: [{ x: 2194 / 5560, y: 1409 / 6770 }, { x: 2228 / 5560, y: 1421 / 6770 }, { x: 2263 / 5560, y: 1434 / 6770 }, { x: 2297 / 5560, y: 1447 / 6770 }] },
  { stationId: 165000, poles: [{ x: 2174 / 5560, y: 1460 / 6770 }, { x: 2209 / 5560, y: 1473 / 6770 }, { x: 2243 / 5560, y: 1486 / 6770 }, { x: 2277 / 5560, y: 1499 / 6770 }] },
  { stationId: 74677, poles: [{ x: 2323 / 5560, y: 4230 / 6770 }, { x: 2343 / 5560, y: 4204 / 6770 }, { x: 2362 / 5560, y: 4177 / 6770 }, { x: 2383 / 5560, y: 4149 / 6770 }] },
  { stationId: 74746, poles: [{ x: 2320 / 5560, y: 4377 / 6770 }, { x: 2253 / 5560, y: 4327 / 6770 }, { x: 2273 / 5560, y: 4299 / 6770 }, { x: 2293 / 5560, y: 4272 / 6770 }] },
  { stationId: 74719, poles: [{ x: 2345 / 5560, y: 4344 / 6770 }, { x: 2365 / 5560, y: 4317 / 6770 }, { x: 2385 / 5560, y: 4289 / 6770 }, { x: 2406 / 5560, y: 4262 / 6770 }] },
];

export class CampusMapLocations {
  static find(stationId: number): CampusMapPoint | undefined {
    return STREET_POINTS.find(point => point.stationId === stationId) || MAIN_C_POINTS.find(point => point.stationId === stationId);
  }

  static findOutlet(stationId: number, serial: number): CampusMapPoint | undefined {
    if (!Number.isInteger(serial) || serial < 1 || serial > 8) return undefined;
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
